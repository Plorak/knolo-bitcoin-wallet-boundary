import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import assert from 'node:assert/strict';

// One outstanding request at a time. Keep stdin open until the server answers.
export async function search(server, config, options, queries) {
  const child = spawn(process.execPath, [server, '--config', config], {
    ...options, stdio: ['pipe', 'pipe', 'inherit'], timeout: 30000
  });
  const reader = createInterface({ input: child.stdout });
  const lines = reader[Symbol.asyncIterator]();
  let nextId = 0;
  function send(message) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  }
  async function request(method, params) {
    const id = ++nextId;
    send({ id, method, params });
    while (true) {
      const line = await lines.next();
      assert.ok(!line.done, 'MCP closed before replying');
      const reply = JSON.parse(line.value);
      if (reply.id === undefined) continue;
      assert.equal(reply.id, id);
      assert.ok(!reply.error && !reply.result.isError, line.value);
      return reply.result;
    }
  }

  try {
    const hello = await request('initialize', {
      protocolVersion: '2025-11-25', capabilities: {},
      clientInfo: { name: 'wallet-boundary', version: '1.0.0' }
    });
    assert.equal(hello.serverInfo.name, 'knolo');
    send({ method: 'notifications/initialized' });
    const results = [];
    for (const query of queries) {
      const { structuredContent: { hits, receipts } } = await request('tools/call', {
        name: 'knolo_search', arguments: { query }
      });
      assert.equal(hits.length, 1, query);
      assert.equal(receipts.length, 1);
      const [hit] = hits;
      assert.equal(hit.match, 'all');
      assert.equal(hit.imageId, 'skills');
      assert.equal(hit.receiptId, receipts[0].receiptId);
      results.push(hit);
    }
    return results;
  } finally {
    child.stdin.end();
    reader.close();
  }
}
