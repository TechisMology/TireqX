//! Protocol-agnostic adapter layer between external clients (MCP, CLI, IDE plugins, tests) and TireqX Core.
//!
//! - [`DirectAdapter`]: accesses local SQLite via TireqX Core directly when the desktop app is closed.
//! - [`AppAdapter`]: executes inside the running desktop app using its shared `DbState` and `AppWindow`.
//! - [`BridgeAdapter`]: forwards commands over the authenticated loopback control channel to the running app.

pub mod app;
pub mod bridge;
pub mod direct;

pub use app::AppAdapter;
pub use bridge::BridgeAdapter;
pub use direct::DirectAdapter;

use crate::core::{EnsureCollectionOutcome, IfExists};
use crate::models::{
    CollectionWithRequests, EnvironmentItem, EnvironmentVar, HttpResponsePayload, RequestItem,
};
use serde::Deserialize;

/// What the desktop app window must do after an external command ran inside the desktop process.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AppEvent {
    /// Reload collections and environments after an actual database write.
    DataChanged,
    /// Show the saved request with this id in a tab.
    OpenRequest(String),
}

/// The desktop app window interface observed by in-app and bridged adapters.
pub trait AppWindow: Send + Sync {
    /// Tells the window what UI state to update.
    fn notify(&self, event: AppEvent);
    /// Opens the saved request, sends it as the Send button does, and waits for the outcome.
    fn send(&self, request_id: &str) -> Result<SendOutcome, String>;
}

/// One assertion of a request's test script.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TestOutcome {
    pub name: String,
    pub passed: bool,
    #[serde(default)]
    pub error: Option<String>,
}

/// What the window shows after sending a request. `error` means no response was received.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SendOutcome {
    #[serde(default)]
    pub error: Option<String>,
    #[serde(default)]
    pub response: Option<HttpResponsePayload>,
    #[serde(default)]
    pub environment: Option<String>,
    #[serde(default)]
    pub test_results: Vec<TestOutcome>,
    #[serde(default)]
    pub test_error: Option<String>,
}

/// Transport-independent adapter contract between any external client and TireqX Core.
pub trait TireqxAdapter: Send + Sync {
    /// Lists every saved collection and its nested requests.
    fn list_collections(&self) -> Result<Vec<CollectionWithRequests>, String>;

    /// Loads one saved request by id.
    fn get_request(&self, id: &str) -> Result<RequestItem, String>;

    /// Lists every saved environment and its variables.
    fn list_environments(&self) -> Result<Vec<EnvironmentItem>, String>;

    /// Atomically creates a new inactive environment when its name is unused.
    fn create_environment(
        &self,
        name: String,
        variables: Vec<EnvironmentVar>,
    ) -> Result<EnvironmentItem, String>;

    /// Atomically resolves or creates a collection according to `if_exists`.
    fn ensure_collection(
        &self,
        name: String,
        if_exists: Option<IfExists>,
    ) -> Result<EnsureCollectionOutcome, String>;

    /// Atomically appends a new request to an existing collection without overwriting.
    fn save_request(&self, request: RequestItem) -> Result<RequestItem, String>;

    /// Opens a saved request in the running desktop window.
    fn open_request(&self, id: &str) -> Result<(), String>;

    /// Sends a saved request in the running desktop window and returns the request and outcome.
    fn send_request(&self, id: &str) -> Result<(RequestItem, SendOutcome), String>;
}
