// Stands in for a command of the Mac in the dry run: hands its arguments to the fake phone in the
// test's process and prints the answer.
import { request } from 'node:http';

const body = JSON.stringify({ name: process.argv[2], args: process.argv.slice(3) });
const call = request({ host: '127.0.0.1', port: process.env.FAKE_PORT, method: 'POST' }, (answer) => {
  let text = '';
  answer.setEncoding('utf8').on('data', (data) => (text += data)).on('end', () => {
    const { code, out } = JSON.parse(text);
    process.stdout.write(out);
    process.exitCode = code;
  });
});
call.end(body);
