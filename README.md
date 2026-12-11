# grist-cli

JSON on stdin for [Grist](https://github.com/gristlabs/grist-core)
records. Record calls go through the official `grist-api` library.
Creating a document or a table uses the HTTP API, because that
library does not expose those calls.

## Setup

```sh
npm install
export GRIST_API_KEY=your-key
export GRIST_SERVER=https://docs.getgrist.com
```

`GRIST_SERVER` is the server origin, with no path and no trailing
slash. `GRIST_WORKSPACE` selects the workspace for `docs` and
`create doc`. The default name is `Home`.

`grist-api` 0.1.7 depends on axios 0.21.4. That axios line has
published advisories and no fixed release.

## Commands

```text
grist-cli docs
grist-cli fetch DOC TABLE
grist-cli add DOC TABLE
grist-cli update DOC TABLE
grist-cli delete DOC TABLE
grist-cli sync DOC TABLE
grist-cli create doc
grist-cli create table DOC
```

`fetch` reads `{"Column":["value"]}` from stdin when stdin is not a
terminal. `add` and `update` read a list of row objects. `update`
rows include a numeric `id`. `delete` reads a list of numeric row
ids. `sync` reads `{"keys":["Col"],"records":[...]}`. An optional
`filters` field limits the rows `sync` may update. `create doc`
reads `{"name":"..."}`. Optional `workspaceId` skips the workspace
lookup. `create table` reads `{"id":"Name","columns":[...]}` or
`{"tables":[...]}`.

Output is JSON on stdout. Errors go to stderr and exit non-zero.
The key is read from `GRIST_API_KEY` and is removed from error text.

## Tests

```sh
npm test
```

Tests do not call a Grist server.
# grist-cli
