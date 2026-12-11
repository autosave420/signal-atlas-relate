# 90-second demo outline

Keep the app visible while recording at <http://127.0.0.1:8791/>. The bundled graph uses synthetic examples.

| Time | On screen | Narration |
| --- | --- | --- |
| 0:00-0:12 | Show the full Knowledge map and the 11-node count. | “Signal Atlas is a local-first reading graph. It connects sources, claims, and topics so a useful relationship does not disappear in a pile of notes.” |
| 0:12-0:28 | Select “A cooler walk through the city”; show its connected topics and claim. | “Each source is a Relate node. Here, one source mentions Urban shade and Public access, and supports a claim about safer walking routes.” |
| 0:28-0:43 | Choose “The small garden map” in Trace a path and click Find shortest path. | “The shortest-path query makes indirect context visible. It traces how two sources meet through shared topics, using graph relationships rather than a text-only guess.” |
| 0:43-0:58 | Search for “repair”, then show the filtered graph. | “Search and filters help narrow a growing reading graph without hiding the links that remain.” |
| 0:58-1:14 | Add a source with title `Neighborhood repair guide`, host `example.org`, topic `Repair and reuse`, and note `Demo entry; synthetic example.` | “Adding a source writes it into the persistent Relate file and links it to a topic in the same operation.” |
| 1:14-1:30 | Show the new source selected, the Relate 1.6.0 indicator, then the repository README. | “Relate runs embedded in the Node process. The graph is stored in atlas.rl, so the code and data can be cloned and inspected together.” |

Before recording, clear the search field, fit the graph, and select the source listed above as the path destination. After recording, restore the demo entry if the repository's bundled database is meant to stay at its original 11 nodes; the app itself preserves user additions locally.
