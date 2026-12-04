//! The command table: looks a command up by name and runs it.

use std::collections::HashMap;
use std::sync::Arc;

use super::{ping, Handler};
use crate::resp::write::Reply;

/// A command gets all the arguments, the name first, and returns its reply.
///
/// It is boxed, so the table can hold closures of different types, and a closure can capture
/// state such as a store.
type Command = Box<dyn Fn(&[Vec<u8>]) -> Reply + Send + Sync>;

/// The longest command name that is looked up, so a huge name is not copied to upper case.
const MAX_NAME_LEN: usize = 32;

/// A table from command name to command.
pub struct Dispatcher {
    commands: HashMap<Vec<u8>, Command>,
}

impl Dispatcher {
    /// Creates a dispatcher that knows `PING` and `ECHO`.
    pub fn new() -> Dispatcher {
        let mut dispatcher = Dispatcher {
            commands: HashMap::new(),
        };
        dispatcher.register("PING", |args| match args {
            [_] => ping(args),
            _ => wrong_arg_count("ping"),
        });
        dispatcher.register("ECHO", |args| match args {
            [_, message] => Reply::Bulk(message.clone()),
            _ => wrong_arg_count("echo"),
        });
        dispatcher
    }

    /// Adds a command, or replaces the one with the same name. The name is case-insensitive.
    pub fn register<F>(&mut self, name: &str, command: F)
    where
        F: Fn(&[Vec<u8>]) -> Reply + Send + Sync + 'static,
    {
        self.commands
            .insert(name.to_ascii_uppercase().into_bytes(), Box::new(command));
    }

    /// Runs the command named by `args[0]`, ignoring case.
    ///
    /// An unknown command or an empty `args` gets an error reply. The name the client sent is
    /// never copied into the reply, because it may contain `\r\n` or be megabytes long.
    pub fn dispatch(&self, args: &[Vec<u8>]) -> Reply {
        let Some(name) = args.first() else {
            return Reply::Error("ERR empty command".to_string());
        };
        if name.len() > MAX_NAME_LEN {
            return unknown_command();
        }
        match self.commands.get(&name.to_ascii_uppercase()) {
            Some(command) => command(args),
            None => unknown_command(),
        }
    }

    /// Turns the dispatcher into a `Handler` for `serve`.
    pub fn handler(self) -> Handler {
        Arc::new(move |args: &[Vec<u8>]| self.dispatch(args))
    }
}

impl Default for Dispatcher {
    fn default() -> Self {
        Dispatcher::new()
    }
}

/// The reply for a command that got the wrong number of arguments. `name` is a fixed,
/// lower-case command name from the code, never text from the client.
pub fn wrong_arg_count(name: &str) -> Reply {
    Reply::Error(format!(
        "ERR wrong number of arguments for '{name}' command"
    ))
}

fn unknown_command() -> Reply {
    Reply::Error("ERR unknown command".to_string())
}
