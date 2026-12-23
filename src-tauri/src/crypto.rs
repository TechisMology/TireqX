use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use ring::aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM, NONCE_LEN};
use ring::rand::{SecureRandom, SystemRandom};
use std::fs;
use std::path::Path;

const ENC_PREFIX: &str = "enc:v1:";
const KEY_FILE_NAME: &str = ".tireqx.key";
const KEY_LEN: usize = 32;

/// Managed Tauri state holding the symmetric cipher for sensitive database columns.
pub struct CryptoState(pub SecretCipher);

/// AES-256-GCM cipher backed by a local 256-bit key stored with owner-only permissions.
pub struct SecretCipher {
    key_bytes: [u8; KEY_LEN],
}

/// Applies strict owner-only filesystem permissions (`0700` for dirs, `0600` for files) on Unix.
#[cfg(unix)]
pub fn restrict_permissions(path: &Path, is_dir: bool) {
    use std::os::unix::fs::PermissionsExt;
    let mode = if is_dir { 0o700 } else { 0o600 };
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(mode));
}

/// No-op permission helper on non-Unix platforms (Windows inherits per-user AppData ACLs).
#[cfg(not(unix))]
pub fn restrict_permissions(_path: &Path, _is_dir: bool) {}

impl SecretCipher {
    /// Loads the existing 256-bit master key from `app_data_dir/.tireqx.key` or creates a new random key.
    pub fn load_or_create(app_data_dir: &Path) -> Result<Self, String> {
        fs::create_dir_all(app_data_dir)
            .map_err(|e| format!("Failed to create app data dir: {e}"))?;
        restrict_permissions(app_data_dir, true);

        let key_path = app_data_dir.join(KEY_FILE_NAME);
        if key_path.exists() {
            restrict_permissions(&key_path, false);
            let encoded = fs::read_to_string(&key_path)
                .map_err(|e| format!("Failed to read encryption key: {e}"))?;
            let decoded = BASE64_STANDARD
                .decode(encoded.trim())
                .map_err(|e| format!("Invalid encryption key encoding: {e}"))?;
            if decoded.len() != KEY_LEN {
                return Err(format!(
                    "Invalid encryption key length: expected {KEY_LEN} bytes, got {}",
                    decoded.len()
                ));
            }
            let mut key_bytes = [0u8; KEY_LEN];
            key_bytes.copy_from_slice(&decoded);
            return Ok(Self { key_bytes });
        }

        let rng = SystemRandom::new();
        let mut key_bytes = [0u8; KEY_LEN];
        rng.fill(&mut key_bytes)
            .map_err(|_| "Failed to generate random encryption key".to_string())?;

        let encoded = BASE64_STANDARD.encode(key_bytes);
        fs::write(&key_path, encoded)
            .map_err(|e| format!("Failed to persist encryption key: {e}"))?;
        restrict_permissions(&key_path, false);

        Ok(Self { key_bytes })
    }

    /// Returns `true` when the stored database value is already encrypted with `enc:v1:`.
    pub fn is_encrypted(raw: &str) -> bool {
        raw.starts_with(ENC_PREFIX)
    }

    /// Encrypts a UTF-8 plaintext string with AES-256-GCM and returns an `enc:v1:<base64>` payload.
    pub fn encrypt(&self, plaintext: &str) -> Result<String, String> {
        let rng = SystemRandom::new();
        let mut nonce_bytes = [0u8; NONCE_LEN];
        rng.fill(&mut nonce_bytes)
            .map_err(|_| "Failed to generate random nonce".to_string())?;

        let unbound = UnboundKey::new(&AES_256_GCM, &self.key_bytes)
            .map_err(|_| "Failed to initialize AES-256-GCM key".to_string())?;
        let key = LessSafeKey::new(unbound);

        let mut in_out = plaintext.as_bytes().to_vec();
        key.seal_in_place_append_tag(
            Nonce::assume_unique_for_key(nonce_bytes),
            Aad::empty(),
            &mut in_out,
        )
        .map_err(|_| "Failed to encrypt sensitive payload".to_string())?;

        let mut combined = Vec::with_capacity(NONCE_LEN + in_out.len());
        combined.extend_from_slice(&nonce_bytes);
        combined.extend_from_slice(&in_out);

        Ok(format!("{ENC_PREFIX}{}", BASE64_STANDARD.encode(combined)))
    }

    /// Decrypts an `enc:v1:` payload with AES-256-GCM, or returns legacy plaintext values unchanged.
    pub fn decrypt_if_needed(&self, raw: &str) -> Result<String, String> {
        let Some(b64_payload) = raw.strip_prefix(ENC_PREFIX) else {
            return Ok(raw.to_string());
        };

        let decoded = BASE64_STANDARD
            .decode(b64_payload.trim())
            .map_err(|e| format!("Failed to base64-decode encrypted payload: {e}"))?;

        if decoded.len() < NONCE_LEN + AES_256_GCM.tag_len() {
            return Err("Encrypted payload is truncated or corrupted".to_string());
        }

        let mut nonce_bytes = [0u8; NONCE_LEN];
        nonce_bytes.copy_from_slice(&decoded[..NONCE_LEN]);
        let mut ciphertext = decoded[NONCE_LEN..].to_vec();

        let unbound = UnboundKey::new(&AES_256_GCM, &self.key_bytes)
            .map_err(|_| "Failed to initialize AES-256-GCM key".to_string())?;
        let key = LessSafeKey::new(unbound);

        let plaintext = key
            .open_in_place(
                Nonce::assume_unique_for_key(nonce_bytes),
                Aad::empty(),
                &mut ciphertext,
            )
            .map_err(|_| "Failed to decrypt payload (invalid key or tampered data)".to_string())?;

        String::from_utf8(plaintext.to_vec())
            .map_err(|e| format!("Decrypted payload is not valid UTF-8: {e}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::now_ms;
    use std::env;

    #[test]
    fn cipher_roundtrip_and_legacy_passthrough() {
        let dir = env::temp_dir().join(format!("tireqx-crypto-test-{}", now_ms()));
        let cipher = SecretCipher::load_or_create(&dir).expect("should create key");

        let secret = r#"{"authType":"bearer","token":"super-secret-token"}"#;
        let enc1 = cipher.encrypt(secret).expect("encrypt 1 should succeed");
        let enc2 = cipher.encrypt(secret).expect("encrypt 2 should succeed");

        assert!(SecretCipher::is_encrypted(&enc1));
        assert_ne!(enc1, enc2, "each encryption should use a unique random nonce");

        let reloaded = SecretCipher::load_or_create(&dir).expect("should reload persisted key");
        assert_eq!(reloaded.decrypt_if_needed(&enc1).unwrap(), secret);
        assert_eq!(
            reloaded.decrypt_if_needed(r#"{"legacy":true}"#).unwrap(),
            r#"{"legacy":true}"#
        );

        let _ = fs::remove_dir_all(&dir);
    }
}
