use std::env;
use std::fs;
use tireqx_lib::crypto::SecretCipher;
use tireqx_lib::db::next_id;

/// Ensures AES-256-GCM encryption produces unique nonces, decrypts cleanly after reload, and passes legacy plaintext through.
#[test]
fn cipher_roundtrip_and_legacy_passthrough() {
    let dir = env::temp_dir().join(format!("tireqx-crypto-rt-{}", next_id("t")));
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

/// Ensures tampered AES-256-GCM payloads are rejected during authenticated decryption.
#[test]
fn cipher_rejects_tampered_ciphertext() {
    let dir = env::temp_dir().join(format!("tireqx-crypto-tamper-{}", next_id("t")));
    let cipher = SecretCipher::load_or_create(&dir).expect("should create key");

    let encrypted = cipher.encrypt("sensitive-value").expect("encrypt should succeed");
    let mut tampered = encrypted.clone();
    let replacement = if tampered.ends_with('A') { 'B' } else { 'A' };
    tampered.pop();
    tampered.push(replacement);

    assert!(cipher.decrypt_if_needed(&tampered).is_err());

    let _ = fs::remove_dir_all(&dir);
}
