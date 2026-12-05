# Optional language-model help (Groq)

When the campus rules cannot understand a question, the server can ask Groq to classify it as a place lookup, a route, a nearest-category search, or no match. The server validates the intent and campus IDs, then runs a deterministic rewrite through the rules. The rule engine writes the answer in English, Russian, or Kazakh. If classification fails, the rules return their usual no-match answer.

## Setup

Set `GROQ_API_KEY` in the server's local `.env` or deployment environment and restart the server. An empty key disables Groq. The model defaults to `openai/gpt-oss-20b`. Set `GROQ_MODEL` to override it. Keep the key in server configuration and out of version control.

## Limits

| Limit | Value |
| --- | --- |
| Groq request timeout | 4 seconds |
| Question text sent | 300 characters |
| Calls per requesting IP | 8 per rolling minute |
| Total calls per server process | 25 per rolling minute |
| Successful rewrite cache | 1 hour |
| No-result cache | 5 minutes |
| In-memory cache size | 500 entries per server process |

The cache key combines the language and lowercase question. Cache hits use no model calls.

## Privacy

The only student data sent to Groq is the question text, up to 300 characters, and the language code. The system prompt includes public campus place IDs and English names. The server uses the caller IP locally for rate limiting and keeps chat history, location context, and account details local.

## Known rule-engine quirks

- Use `Block C` for a Block C lookup. The rules do not recognize `where is Block C`.
- `mini canteen` returns a general food list. `mini` resolves to the Block H Mini Canteen.
- Use `nearest doctor` for the health category.

## Tests

Run `npm test -- tests/llm.test.ts` to exercise the assistant endpoint with a fake model client and check the Groq request with an injected fetch implementation. The tests run without a Groq key or a network connection.

