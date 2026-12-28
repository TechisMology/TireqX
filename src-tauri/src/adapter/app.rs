//! In-app adapter used by the running desktop app's control channel.
//!
//! Reuses the app's single shared SQLite `Mutex<Connection>` and `SecretCipher`, keeping database
//! locks short and never holding the lock while waiting on UI notifications or HTTP execution.

use crate::adapter::{AppEvent, AppWindow, SendOutcome, TireqxAdapter};
use crate::core::{self, EnsureCollectionOutcome, IfExists};
use crate::crypto::SecretCipher;
use crate::models::{CollectionWithRequests, EnvironmentItem, EnvironmentVar, RequestItem};
use rusqlite::Connection;
use std::sync::{Arc, Mutex};

/// Adapts external control calls inside the desktop app process to its shared DB handle and window.
pub struct AppAdapter {
    db: Arc<Mutex<Connection>>,
    cipher: Arc<SecretCipher>,
    window: Arc<dyn AppWindow>,
    allow_write: bool,
    caller_tag: String,
}

impl AppAdapter {
    /// Creates an in-app adapter backed by the shared `DbState`, `CryptoState`, and desktop `AppWindow`.
    pub fn new(
        db: Arc<Mutex<Connection>>,
        cipher: Arc<SecretCipher>,
        window: Arc<dyn AppWindow>,
        allow_write: bool,
    ) -> Self {
        Self { db, cipher, window, allow_write, caller_tag: "app".to_string() }
    }

    /// Sets a caller tag included in process-isolated generated IDs.
    pub fn with_caller_tag(mut self, tag: impl Into<String>) -> Self {
        self.caller_tag = tag.into();
        self
    }

    /// Acquires the shared SQLite mutex and maps poison errors cleanly without panicking.
    fn lock_db(&self) -> Result<std::sync::MutexGuard<'_, Connection>, String> {
        self.db.lock().map_err(|e| format!("DB lock error: {e}"))
    }

    /// Checks whether write operations are permitted on this adapter.
    fn ensure_writable(&self) -> Result<(), String> {
        if !self.allow_write {
            return Err("Write operations are disabled (read-only mode)".to_string());
        }
        Ok(())
    }
}

impl TireqxAdapter for AppAdapter {
    /// Lists every collection using the app's shared SQLite connection.
    fn list_collections(&self) -> Result<Vec<CollectionWithRequests>, String> {
        let conn = self.lock_db()?;
        core::list_collections(&conn, &self.cipher)
    }

    /// Loads one saved request using the app's shared SQLite connection.
    fn get_request(&self, id: &str) -> Result<RequestItem, String> {
        let conn = self.lock_db()?;
        core::find_request(&conn, &self.cipher, id)
    }

    /// Lists every environment using the app's shared SQLite connection.
    fn list_environments(&self) -> Result<Vec<EnvironmentItem>, String> {
        let conn = self.lock_db()?;
        core::list_environments(&conn, &self.cipher)
    }

    /// Atomically creates a new inactive environment and notifies the window after releasing the DB lock.
    fn create_environment(
        &self,
        name: String,
        variables: Vec<EnvironmentVar>,
    ) -> Result<EnvironmentItem, String> {
        self.ensure_writable()?;
        if name.trim().is_empty() {
            return Err("Environment name cannot be empty".to_string());
        }
        let saved = {
            let conn = self.lock_db()?;
            let prefix = format!("env-{}{}", self.caller_tag, std::process::id());
            core::create_environment_unique(&conn, &self.cipher, &name, variables, &prefix)?
        };
        self.window.notify(AppEvent::DataChanged);
        Ok(saved)
    }

    /// Atomically resolves or creates a collection and notifies the window only when a new one was created.
    fn ensure_collection(
        &self,
        name: String,
        if_exists: Option<IfExists>,
    ) -> Result<EnsureCollectionOutcome, String> {
        self.ensure_writable()?;
        if name.trim().is_empty() {
            return Err("Collection name cannot be empty".to_string());
        }
        let outcome = {
            let conn = self.lock_db()?;
            core::ensure_collection(&conn, &self.cipher, &name, if_exists)?
        };
        if outcome.did_mutate() {
            self.window.notify(AppEvent::DataChanged);
        }
        Ok(outcome)
    }

    /// Atomically appends a request and notifies the window after releasing the DB lock.
    fn save_request(&self, request: RequestItem) -> Result<RequestItem, String> {
        self.ensure_writable()?;
        let saved = {
            let conn = self.lock_db()?;
            core::append_request(&conn, &self.cipher, request)?
        };
        self.window.notify(AppEvent::DataChanged);
        Ok(saved)
    }

    /// Verifies the request exists, releases the DB lock, then asks the window to open it in a tab.
    fn open_request(&self, id: &str) -> Result<(), String> {
        {
            let conn = self.lock_db()?;
            core::find_request(&conn, &self.cipher, id)?;
        }
        self.window.notify(AppEvent::OpenRequest(id.to_string()));
        Ok(())
    }

    /// Verifies the request exists, releases the DB lock, then asks the window to execute and return it.
    fn send_request(&self, id: &str) -> Result<(RequestItem, SendOutcome), String> {
        self.ensure_writable()?;
        let request = {
            let conn = self.lock_db()?;
            core::find_request(&conn, &self.cipher, id)?
        };
        let outcome = self.window.send(id)?;
        Ok((request, outcome))
    }
}
