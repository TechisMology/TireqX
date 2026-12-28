//! Direct adapter that accesses local SQLite through TireqX Core without requiring a running desktop app.

use crate::adapter::{SendOutcome, TireqxAdapter};
use crate::core::{self, EnsureCollectionOutcome, IfExists};
use crate::crypto::SecretCipher;
use crate::db::{open_db_read_only, open_db_read_write};
use crate::models::{CollectionWithRequests, EnvironmentItem, EnvironmentVar, RequestItem};
use rusqlite::Connection;
use std::path::PathBuf;

/// Adapts direct local SQLite access to [`TireqxAdapter`] via TireqX Core.
#[derive(Debug, Clone)]
pub struct DirectAdapter {
    data_dir: PathBuf,
    allow_write: bool,
    caller_tag: String,
}

impl DirectAdapter {
    /// Creates a direct adapter for `data_dir`, permitting writes only when `allow_write` is `true`.
    pub fn new(data_dir: PathBuf, allow_write: bool) -> Self {
        Self { data_dir, allow_write, caller_tag: "ext".to_string() }
    }

    /// Sets a caller tag (e.g. `"mcp"` or `"cli"`) included in process-isolated generated IDs.
    pub fn with_caller_tag(mut self, tag: impl Into<String>) -> Self {
        self.caller_tag = tag.into();
        self
    }

    /// Returns the data directory path backing this adapter.
    pub fn data_dir(&self) -> &PathBuf {
        &self.data_dir
    }

    /// Opens SQLite read-only and verifies the existing encryption key before reading.
    fn open_read(&self) -> Result<(Connection, SecretCipher), String> {
        let conn = open_db_read_only(&self.data_dir)?;
        let cipher = SecretCipher::load_existing(&self.data_dir)?;
        core::verify_key(&conn, &cipher)?;
        Ok((conn, cipher))
    }

    /// Opens SQLite read-write and verifies the existing encryption key, refusing in read-only mode.
    fn open_write(&self) -> Result<(Connection, SecretCipher), String> {
        if !self.allow_write {
            return Err("Write operations are disabled (read-only mode)".to_string());
        }
        let conn = open_db_read_write(&self.data_dir)?;
        let cipher = SecretCipher::load_existing(&self.data_dir)?;
        core::verify_key(&conn, &cipher)?;
        Ok((conn, cipher))
    }
}

impl TireqxAdapter for DirectAdapter {
    /// Lists every collection and its nested requests directly from SQLite.
    fn list_collections(&self) -> Result<Vec<CollectionWithRequests>, String> {
        let (conn, cipher) = self.open_read()?;
        core::list_collections(&conn, &cipher)
    }

    /// Loads one saved request by id directly from SQLite.
    fn get_request(&self, id: &str) -> Result<RequestItem, String> {
        let (conn, cipher) = self.open_read()?;
        core::find_request(&conn, &cipher, id)
    }

    /// Lists every environment directly from SQLite.
    fn list_environments(&self) -> Result<Vec<EnvironmentItem>, String> {
        let (conn, cipher) = self.open_read()?;
        core::list_environments(&conn, &cipher)
    }

    /// Atomically creates a new inactive environment with a process-isolated ID prefix.
    fn create_environment(
        &self,
        name: String,
        variables: Vec<EnvironmentVar>,
    ) -> Result<EnvironmentItem, String> {
        if name.trim().is_empty() {
            return Err("Environment name cannot be empty".to_string());
        }
        let (conn, cipher) = self.open_write()?;
        let prefix = format!("env-{}{}", self.caller_tag, std::process::id());
        core::create_environment_unique(&conn, &cipher, &name, variables, &prefix)
    }

    /// Atomically resolves or creates a collection according to `if_exists`.
    fn ensure_collection(
        &self,
        name: String,
        if_exists: Option<IfExists>,
    ) -> Result<EnsureCollectionOutcome, String> {
        if name.trim().is_empty() {
            return Err("Collection name cannot be empty".to_string());
        }
        let (conn, cipher) = self.open_write()?;
        core::ensure_collection(&conn, &cipher, &name, if_exists)
    }

    /// Atomically appends a new request to an existing collection.
    fn save_request(&self, request: RequestItem) -> Result<RequestItem, String> {
        let (conn, cipher) = self.open_write()?;
        core::append_request(&conn, &cipher, request)
    }

    /// Reports that opening tabs requires a running desktop app via the control bridge.
    fn open_request(&self, _id: &str) -> Result<(), String> {
        Err("open_request requires a running TireqX desktop app connected via the control bridge".to_string())
    }

    /// Reports that sending requests requires a running desktop app via the control bridge.
    fn send_request(&self, _id: &str) -> Result<(RequestItem, SendOutcome), String> {
        Err("send_request requires a running TireqX desktop app connected via the control bridge".to_string())
    }
}
