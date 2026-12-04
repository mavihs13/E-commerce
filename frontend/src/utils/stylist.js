// Talks to the shop's AI stylist. The answer streams back as server-sent events
// (status, text, products, then done or error); on(event, data) is called for each.
// Refusals before the stream starts (switched off, too many messages, a bad request)
// come back as an Error with the server's message.
export async function askStylist({ url, token, messages, signal, on }) {
  const response = await fetch(`${url}/api/stylist/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { token } : {}) },
    body: JSON.stringify({ messages }),
    signal,
  })
  if (!response.headers.get('content-type')?.includes('text/event-stream')) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.message || "The stylist couldn't answer just now. Try again.")
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    let end
    while ((end = buffer.indexOf('\n\n')) !== -1) {
      const chunk = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      const event = chunk.match(/^event: (.*)$/m)?.[1]
      const data = chunk.match(/^data: (.*)$/m)?.[1]
      if (event) on(event, data ? JSON.parse(data) : {})
    }
  }
}
