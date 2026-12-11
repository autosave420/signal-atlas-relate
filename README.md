# Signal Atlas

**A local-first reading graph that makes the links between sources, claims, and topics visible.**

Signal Atlas helps a researcher move from a saved source to the ideas it mentions, the claims it supports, and the related topics worth exploring next. The graph is deliberately inspectable: every connection is explicit, and a shortest-path query can show how two items are related.

## Use case

Reading notes often live in separate tabs and documents. Signal Atlas puts them in one navigable graph. A source can mention topics and support claims; claims can be about topics; topics can overlap. Search narrows the graph, selecting a node reveals its direct connections, and the path finder traces a route of up to five hops between any two nodes.

## How it uses Relate

- **Mode:** single-file store.
- **Why this mode:** the complete graph is easy to keep, inspect, copy, and run locally without a database service.
- **What the graph models:** `Source`, `Topic`, and `Claim` nodes joined by `MENTIONS`, `SUPPORTS`, `ABOUT`, and `OVERLAPS_WITH` relationships.
- **How it works:** the Node.js server embeds `@relate/relate`; parameterized Cypher reads and writes the persistent graph, and the browser renders results from those live queries.

The bundled starter graph is synthetic demonstration data, not research evidence. Adding a source stores its title and URL host as labels; the app does not fetch or verify URLs. A graph edge records a user's organization of ideas, not proof that a claim is true.

## Setup and run

Requirements: Node.js 18 or later and npm.

```sh
npm install
npm start
```

Open <http://127.0.0.1:8791>. The first run seeds the bundled example graph. Search or filter the list, select a node to inspect its connections, then use **Find shortest path** to trace a relationship. Use **Add source** to save a source and connect it to a topic.

Run the checks with:

```sh
npm test
```

## Where the data lives

The persistent Relate store is [`atlas.rl`](./atlas.rl), in the repository root. Keep it to retain the bundled graph and any additions; the server opens this file directly on startup.

## Demo

See [`DEMO_SCRIPT.md`](./DEMO_SCRIPT.md) for a 90-second walkthrough outline.

## Credits

Built for the Relate by Neo4j Hackathon. AI assistance was used for implementation and testing; the author reviewed the code and ran the app locally. Relate is Apache-2.0; this project uses `@relate/relate` 1.6.0.
