# Demo video script (under 3:00)

Record the poster and worker clips separately, then join them. Cut out loading and waiting.

## Before recording

1. Open https://groundwork-backend-urpm.onrender.com and wait for it to load. Reload it every 10 minutes so the job is not lost.
2. Poster phone: wallet connected, test tokens received.
3. Worker phone: a different wallet, connected, with test tokens. Its location must be near the job pin.
4. On an emulator, set a location under Extended controls first.
5. In Fake Wallet, always tap **Authorize**, then **Send transaction to cluster**, within a minute.

## Shots

| Starts | Show | Say |
|---|---|---|
| 0:00 | What Groundwork is | "This is Groundwork. Real world jobs on a map, paid in a community's own token, with the pay locked on Solana before the work starts." |
| 0:11 | Posting a job: example tasks, dollar pay, locked on Solana | "A community posts a job on a map. Hang posters, staff a meetup table, clean a park, or photograph a venue. The pay is set in dollars. Then it is locked on Solana, in the community's own token." |
| 0:27 | Proof, live price, 2% fee | "Someone nearby does the job, and proves it with a photo taken inside the app. Then they are paid tokens worth that dollar amount, at the live price, less a two percent platform fee." |
| 0:43 | Why Solana | "Why Solana? Because the money is locked in a program on the blockchain, not in the client's pocket. Anyone can check it. And the fees are tiny, so even a small job makes sense." |
| 0:55 | Why CoinGecko, then the Check tab: USDC and BONK | "Why CoinGecko? Before a token can pay for anything, it has to pass a safety check, built on CoinGecko onchain data. A worker should never be paid in a token that cannot be sold. USDC is blocked, because its issuer can still mint and freeze. BONK passes all seven checks." |
| 1:14 | Client phone: connect, token, job, pin, review, sign | "Now let me show you the app, working on Solana devnet. I connect my wallet, choose a token, and write the job. I pay fifteen dollars for one worker, and drop a pin on the map. The worker gets fourteen dollars and seventy cents, and our fee is two percent. I sign, and the money is locked. Anyone can open this escrow on Solana Explorer, and see the locked tokens." |
| 1:46 | Worker phone: map, accept, proof camera, sign | "Now I am the worker, on a second phone. I find the job on the map, see the pay, and accept it. At the place, I take a live photo, with a one time code and my GPS location. Old gallery photos are not accepted. Then I sign, and the photo's fingerprint is saved on Solana." |
| 2:09 | Countdown, then the dispute option | "But what if the client goes silent? After a waiting time, the worker taps Get paid, and collects without them. If the client disputes, the money stays locked until our reviewer decides." |
| 2:23 | Client approves, worker is paid | "Here, the client checks the photo, and approves. The token is checked once more, and the worker is paid. Fourteen dollars and seventy cents. The payment goes straight from the escrow to the worker's wallet, and unused tokens go back to the client." |
| 2:42 | End card | "You can install the app and try it yourself. The code, the contract, and the test transactions are all linked on our GitHub. This is Groundwork. Do the work, and get paid. Thank you." |

## Keep it accurate

- The test token on devnet is a stand-in that uses BONK's live mainnet price.
- The program refuses fake Seeker Genesis Tokens, and the backend finds real ones on mainnet. Do not say this was tested on a Seeker device.
- The narration is an AI clone of a team member's own voice, made with Fish Audio from their recording.
- Disputes are decided by the project's own reviewer. Do not call this decentralized.
