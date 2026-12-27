// The text view in a terminal: bun apps/world/src/views/terminal.ts <address of the messages> [session] [role]
import { createClient } from './client.ts'
import { ofThisProgram, overTheNet } from './over-the-net.ts'
import { createTextView } from './text-view.ts'

const [address, session, from] = process.argv.slice(2)
if (address === undefined) throw new Error('say the address of the messages, as http://127.0.0.1:4583/messages')
const view = createTextView(createClient({ transport: overTheNet(address), ...ofThisProgram }), { ...(session === undefined ? {} : { session }), ...(from === undefined ? {} : { from }) })
console.log(await view.enter('help'))
process.stdout.write('> ')
for await (const typed of console) {
  console.log(await view.enter(typed))
  process.stdout.write('> ')
}
