# Plugin

The JetBrains plugin. See [architecture.md](../architecture.md) for how it fits into the system.

## Run the checks without the IDE

`runChecks` runs the checks of a Go or Rust project (a directory with a `go.mod` or `Cargo.toml`) and prints the `CheckResult` JSON to stdout. It uses the same runners as the plugin and needs the toolchain (`go` or `cargo`) on the `PATH`, but not the IDE.

```sh
cd plugin
./gradlew -q runChecks -PprojectDir=/path/to/project
```

To check a reference solution, copy a template, a solution and its tests into one directory and run the task on it:

```sh
dir=$(mktemp -d)
cp -r ../content/template-go/. ../content/go/redis-server/solutions/01-parse-simple-string/. \
  ../content/go/redis-server/tests/01-parse-simple-string/. "$dir"
./gradlew -q runChecks -PprojectDir="$dir"
```

The task reports to nobody: it does not call the API. Its exit code is the result of the checks, `0` for passed and non-zero for failed.
