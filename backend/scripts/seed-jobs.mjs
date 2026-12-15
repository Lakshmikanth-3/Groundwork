// Creates the demo jobs in LIST on devnet, each funded by a real escrow, and writes
// seed/jobs.json. The backend loads that file on start, so the map is never empty
// after the free host wipes its disk. Safe to re-run: existing titles are skipped.
//   node scripts/seed-jobs.mjs        (needs .secrets/faucet.json)
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import {
  address, appendTransactionMessageInstructions, createKeyPairSignerFromBytes, createSolanaRpc, createTransactionMessage,
  getAddressEncoder, getBase64EncodedWireTransaction, getProgramDerivedAddress, getSignatureFromTransaction, pipe,
  setTransactionMessageFeePayerSigner, setTransactionMessageLifetimeUsingBlockhash, signTransactionMessageWithSigners,
} from '@solana/kit'
import { ASSOCIATED_TOKEN_PROGRAM_ADDRESS, findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstructionAsync, getMintToInstruction, TOKEN_PROGRAM_ADDRESS } from '@solana-program/token'

const RPC = process.env.SOLANA_RPC_URL ?? 'https://api.devnet.solana.com'
const API = process.env.API_URL ?? 'https://groundwork-backend-urpm.onrender.com'
const PROGRAM = address('HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ')
const MINT = address('EnrJP4CAaz5xsp8jW86EaLrcGmAqmxMovZ4u1kpnFNGY')
const SYSTEM = address('11111111111111111111111111111111')
const DECIMALS = 6
const DAYS = 45
const OUT = new URL('../seed/jobs.json', import.meta.url)

// title | what to do | lat | lng | dollars | workers
const LIST = `
Count the benches facing the sea at Marina Beach|Walk the stretch near the lighthouse. Photo: one bench with the sea behind it.|13.0500|80.2824|8|2
Photograph the Kapaleeshwarar Temple tower at street level|Take it from the public road. Photo: the full east tower.|13.0336|80.2702|6|1
Check that the T. Nagar public water taps work|Test two taps near Panagal Park. Photo: a tap running.|13.0418|80.2341|12|1
Hand out 20 meetup flyers at Elliot's Beach|Offer them politely and bin any leftovers. Photo: flyers in hand at the beach.|12.9990|80.2718|18|2
Sort one bag of plastic at Adyar riverside|Pick up and tie one full bag. Photo: the tied bag on site.|13.0130|80.2565|20|3
List the food stalls open after 8 pm in Besant Nagar|Write names and one price each. Photo: your written list.|13.0003|80.2667|14|1
Test wheelchair access at Chennai Central station|Use the main entrance ramp. Photo: the ramp and the door.|13.0827|80.2757|16|1
Record the bus numbers at Koyambedu bus stand|Note ten route numbers. Photo: one route board.|13.0678|80.2057|10|1
Water the saplings at Semmozhi Poonga|Ask the staff first. Photo: one watered sapling.|13.0509|80.2515|9|2
Map the shaded parking spots near Anna Nagar Tower Park|Count spots on one side. Photo: the shaded row.|13.0869|80.2146|11|1
Ask 5 shopkeepers in Mylapore if they take digital payments|Yes or no is enough, no names. Photo: your tally sheet.|13.0368|80.2676|22|1
Report broken street lights on OMR near Thoraipakkam|Note pole numbers on one 500 m stretch. Photo: one dark pole.|12.9416|80.2362|13|1
Photograph the rain drains in Velachery|Show whether they are clear or blocked. Photo: one drain, no people.|12.9755|80.2207|12|2
Put up a blood donation notice at Guindy|Use a public notice board only. Photo: the notice on the board.|13.0067|80.2206|15|1
Measure phone signal at Tambaram station|Run one speed test per platform end. Photo: the test result.|12.9249|80.1180|7|2
Find a quiet study spot near Cubbon Park|Check seats and noise for 15 minutes. Photo: the empty seat.|12.9763|77.5929|10|1
Count electric scooters parked on MG Road, Bengaluru|One side of the road, one pass. Photo: one parked row.|12.9756|77.6068|9|1
Check the lake path signs at Ulsoor Lake|Note any sign that is missing or faded. Photo: one sign.|12.9817|77.6199|11|1
Photograph the tide level at Marine Drive|Take it from the promenade. Photo: sea wall and water line.|18.9440|72.8235|8|1
Deliver a thank-you card to a community library in Dadar|Any public library that accepts it. Photo: the card at the desk.|19.0178|72.8478|17|1
Clean up litter for 30 minutes at Juhu Beach|Wear gloves. Photo: your full bag on the sand.|19.0988|72.8267|25|4
Note the ticket queue time at the Gateway of India ferry|Time one person from start to counter. Photo: the queue from behind.|18.9220|72.8347|10|1
Check opening hours at Lodhi Garden gates|Visit two gates. Photo: the hours board.|28.5931|77.2197|7|1
Find free drinking water near India Gate|Mark one working point. Photo: the water point.|28.6129|77.2295|9|1
Photograph the cycle lane in Connaught Place|Show if it is blocked. Photo: 20 metres of lane.|28.6315|77.2167|12|1
Compare the price of chai at 3 stalls near Charminar|Write the three prices. Photo: one cup with the price list.|17.3616|78.4747|6|2
Count the working lamps at Hussain Sagar promenade|After sunset, 300 metres. Photo: the lit path.|17.4239|78.4738|11|1
Photograph tram stop signs near Esplanade, Kolkata|Two stops are enough. Photo: one clear sign.|22.5645|88.3516|8|1
Check the ferry timetable at Howrah Ghat|Compare the board with one real departure. Photo: the board.|22.5850|88.3468|10|1
Help paint a plant pot at a Kochi waterfront garden|Ask the caretaker first. Photo: the painted pot.|9.9658|76.2421|19|1
Review the recycling bins at Merlion Park|Are the labels readable? Photo: one bin label.|1.2868|103.8545|14|1
Count picnic tables at East Coast Park|Area near one car park. Photo: one empty table.|1.3008|103.9122|12|1
Take a lunch-hour photo of Lau Pa Sat seating|Show free tables, avoid faces. Photo: the seating area.|1.2806|103.8504|15|1
Check the lifts at KL Sentral station|Try two public lifts. Photo: a lift with its door open.|3.1340|101.6865|13|1
Photograph the fountain at KLCC Park|Is it running? Photo: the fountain.|3.1553|101.7150|9|1
Pick up 15 bottles at Lumphini Park|Use the recycling point. Photo: bottles before you drop them.|13.7314|100.5415|16|2
Note boat arrival times at Sathorn Pier|Record three arrivals. Photo: the pier sign.|13.7188|100.5130|9|1
Test the crosswalk button at Ben Thanh Market|Press once and time the light. Photo: the button.|10.7725|106.6980|7|1
Photograph the bike racks near Hoan Kiem Lake|Show how full they are. Photo: one rack.|21.0287|105.8524|8|1
Check the exercise equipment at Rizal Park|Note anything broken. Photo: one machine.|14.5826|120.9787|11|1
Count open food carts at Monas, Jakarta|One walk around the gate. Photo: one cart, ask first.|-6.1754|106.8272|10|1
Find a seat with a power socket near Shibuya Station|Public space only. Photo: the socket.|35.6595|139.7005|18|1
Photograph the notice board at Yoyogi Park|All notices readable. Photo: the board.|35.6717|139.6949|12|1
Check the beach showers at Dubai Kite Beach|Try one shower. Photo: the shower running.|25.1640|55.2030|15|1
Plant one native seedling at Karura Forest|Join a ranger-approved spot. Photo: the planted seedling.|-1.2370|36.8350|24|3
Compare data bundle prices at Computer Village, Lagos|Ask three sellers. Photo: your price list.|6.5950|3.3420|20|1
Photograph the steps of the Alexanderplatz clock|Show any damage. Photo: the base of the clock.|52.5219|13.4132|12|1
Check the book exchange shelf near Mauerpark|How many books are there? Photo: the shelf.|52.5436|13.4026|14|1
Count free cycle hire docks at Hyde Park Corner|One station, one count. Photo: the docks.|51.5027|-0.1527|13|1
Leave a kind note on a community board in Camden|Use a public board. Photo: the note pinned up.|51.5390|-0.1426|17|1
Time the tram at Praca do Comercio, Lisbon|Wait for one tram. Photo: the tram stop.|38.7075|-9.1364|11|1
Check the water refill point in Washington Square Park|Fill one bottle. Photo: bottle at the tap.|40.7308|-73.9973|15|1
Photograph the community garden gate in the East Village|From the pavement. Photo: the gate and its hours.|40.7265|-73.9815|16|1
Count the free chess tables at Union Square|One count in the afternoon. Photo: one free table.|40.7359|-73.9911|10|1
Pick up 10 pieces of litter at Dolores Park|Bin them on site. Photo: the pieces before you bin them.|37.7596|-122.4269|18|2
Check the bike pump at the Ferry Building|Does it hold pressure? Photo: the pump.|37.7955|-122.3937|12|1
Photograph the trail map at Shoreline Lake|All text readable. Photo: the map board.|37.4316|-122.0880|14|1
Count the bike racks along Castro Street|Two blocks, one side. Photo: one rack.|37.3940|-122.0790|11|1
Check the trail sign at Permanente Creek|Is it standing and readable? Photo: the sign.|37.4250|-122.0870|9|1
Test the picnic area taps at Charleston Park|Open and close one tap. Photo: the tap.|37.4222|-122.0818|13|2
`.trim().split('\n').map((l) => {
  const [title, description, lat, lng, usd, slots] = l.split('|')
  return { title, description, lat: +lat, lng: +lng, usd: +usd, slots: +slots }
})
if (new Set(LIST.map((j) => j.title)).size !== LIST.length) throw new Error('Duplicate title')
for (const j of LIST) if (j.title.length > 80 || !Number.isFinite(j.lat + j.lng + j.usd + j.slots)) throw new Error(`Bad job: ${j.title}`)

// Same geohash as app/src/lib/chain.ts, so the on-chain location commitment can be checked.
function geohash(lat, lng, precision = 9) {
  const A = '0123456789bcdefghjkmnpqrstuvwxyz'
  const r = { lat: [-90, 90], lng: [-180, 180] }
  let out = '', even = true, bit = 0, ch = 0
  while (out.length < precision) {
    const k = even ? 'lng' : 'lat', v = even ? lng : lat, mid = (r[k][0] + r[k][1]) / 2
    ch = (ch << 1) | (v >= mid ? 1 : 0)
    r[k][v >= mid ? 0 : 1] = mid
    even = !even
    if (++bit === 5) (out += A[ch], bit = 0, ch = 0)
  }
  return out
}

const rpc = createSolanaRpc(RPC)
const signer = await createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(readFileSync(new URL('../.secrets/faucet.json', import.meta.url), 'utf8'))))
const [posterAta] = await findAssociatedTokenPda({ mint: MINT, owner: signer.address, tokenProgram: TOKEN_PROGRAM_ADDRESS })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function send(instructions) {
  const { value: blockhash } = await rpc.getLatestBlockhash().send()
  const tx = await signTransactionMessageWithSigners(pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(signer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  ))
  const signature = getSignatureFromTransaction(tx)
  await rpc.sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: 'base64' }).send()
  for (let i = 0; i < 40; i++) {
    await sleep(1000)
    const { value } = await rpc.getSignatureStatuses([signature]).send()
    if (value[0]?.err) throw new Error(`Transaction failed: ${signature}`)
    if (value[0]?.confirmationStatus === 'confirmed' || value[0]?.confirmationStatus === 'finalized') return signature
  }
  throw new Error(`Not confirmed: ${signature}`)
}

const { quote } = await (await fetch(`${API}/api/token/${MINT}/quote?usd=15`)).json()
const price = quote.priceUsd
const done = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : []
const todo = LIST.filter((j) => !done.some((d) => d.title === j.title))
// Long deadlines need a bigger cushion than the app's one-day buffer; the surplus returns at payout.
const perSlot = (j) => BigInt(Math.ceil(((j.usd * 1.5) / price) * 10 ** DECIMALS))
const total = todo.reduce((s, j) => s + perSlot(j) * BigInt(j.slots), 0n)
if (todo.length) {
  await send([
    await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: signer, mint: MINT, owner: signer.address }),
    getMintToInstruction({ mint: MINT, token: posterAta, mintAuthority: signer, amount: total }),
  ])
}
for (const j of todo) {
  const jobId = BigInt(Date.now())
  const id = new Uint8Array(8)
  new DataView(id.buffer).setBigUint64(0, jobId, true)
  const [job] = await getProgramDerivedAddress({ programAddress: PROGRAM, seeds: ['job', getAddressEncoder().encode(signer.address), id] })
  const [vault] = await findAssociatedTokenPda({ mint: MINT, owner: job, tokenProgram: TOKEN_PROGRAM_ADDRESS })
  const hash = geohash(j.lat, j.lng), salt = randomUUID()
  const data = new Uint8Array(8 + 8 * 3 + 2 + 8 + 32 + 1)
  const v = new DataView(data.buffer)
  data.set([178, 130, 217, 110, 100, 27, 82, 119]) // create_job discriminator
  v.setBigUint64(8, jobId, true)
  v.setBigUint64(16, BigInt(Math.round(j.usd * 1e6)), true)
  v.setBigUint64(24, perSlot(j), true)
  v.setUint16(32, j.slots, true)
  v.setBigInt64(34, BigInt(Math.floor(Date.now() / 1000) + DAYS * 86_400), true)
  data.set(createHash('sha256').update(`${hash}:${salt}`).digest(), 42)
  data[74] = 1 // PhotoWithCode
  const R = 0, W = 1, WS = 3
  const acct = (address, role) => ({ address, role })
  const sig = await send([{
    programAddress: PROGRAM,
    accounts: [{ address: signer.address, role: WS, signer }, acct(MINT, R), acct(posterAta, W), acct(job, W), acct(vault, W), acct(TOKEN_PROGRAM_ADDRESS, R), acct(ASSOCIATED_TOKEN_PROGRAM_ADDRESS, R), acct(SYSTEM, R)],
    data,
  }])
  done.push({
    job, poster: signer.address, mint: MINT, title: j.title, description: `${j.description} (Demo job on devnet.)`,
    lat: j.lat, lng: j.lng, radiusM: 300, tokenSymbol: 'Bonk', createdAt: Number(jobId), geohash: hash, geoSalt: salt,
  })
  writeFileSync(OUT, JSON.stringify(done, null, 1) + '\n')
  console.log(done.length, job, j.title, sig.slice(0, 8))
}
console.log('done', done.length)
