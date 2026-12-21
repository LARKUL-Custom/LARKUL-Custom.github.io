# "Render my kitchen": setup (Blender, no AI)

In the 3D designer, the **Render my kitchen** button puts the customer's design in line. Your own PC picks it up,
turns it into a real Cabinet Designer job, renders it in Blender (in the background, no windows), and sends the
picture back. The customer sees their place in line and the minutes left, and gets the picture on screen and by email.
No AI is used anywhere.

Each visitor gets **one free render without an account** (`guestRenders`); for more, they make a free LARKUL account
(email + password, stored on your own site).

## How it stays safe
- **Your PC is never reachable from the internet.** It only calls out to larkul.com every 30 seconds ("anything in line?").
  No ports are opened, no tunnel, nothing to find or attack.
- **It has its own key.** `RENDER_QUEUE_KEY` is a long random password used only by the render queue. It is not your admin
  password. If you ever think it leaked, change it in Netlify and in the hub and the old one stops working right away.
- **Customers only send numbers.** A design is wall corners, sizes, cabinet types from a fixed list and colors as `#rrggbb`.
  The website throws away anything else, and your PC checks it all again before building anything. No customer text,
  files or scripts ever reach Cabinet Designer, Blender or Windows. Blender runs with scripts in files turned off
  (`--disable-autoexec`).
- **Your name for the job is ours, not theirs.** Jobs are named "Website design <date>" in a `Website designs` folder.

## Turn it on (about 5 minutes)
1. Make a key: any long random text, at least 24 characters (a password manager's "generate" works).
2. Netlify → larkul-website → **Site configuration → Environment variables** → add `RENDER_QUEUE_KEY` with that key
   (mark it secret). It's read the next time you deploy.
3. Hub → **Website** tab → **Render queue** → paste the same key → **Save**. Leave the hub running.
4. When you're ready, deploy (your choice of when), then `/admin` → **3D designer prices** → untick
   **Show "Coming soon"** → **Publish**.

To send the finished picture by email the site uses the same email setup as order emails
(`RESEND_API_KEY`, `EMAIL_FROM`). Without it the render still shows on screen and in the customer's account.

## How it treats your PC
- **One render at a time**, with a short rest between renders.
- **Graphics card when it's quiet** (also while you're working, as long as the card isn't busy). If your own 3D work
  or a game is using the card, it renders on half the processor at the lowest Windows priority instead.
- **Your own Blender always goes first.** If you press Blender in Cabinet Designer, the queue render stops and goes back in line.
- **Pause** any time in the hub (Render queue → Pause). Customers then see "taking a bit longer, we'll email you".
- The room file is deleted after each render. The full-size picture is kept in the job's Renderings folder.

## Your settings: `render-settings.mjs`
| Setting | What it does | Starts at |
|---|---|---|
| `perAccount` | Renders per month for each signed-in customer (you as the owner have no limit) | 5 |
| `guestRenders` | Free renders per month before an account is needed | 1 |
| `paused` | `true` stops new renders on the site | false |
| `maxWaiting` | Most designs allowed in line at once | 40 |
| `keepDays` | How long finished pictures stay on the site | 365 |

## What it costs
Nothing per render. Pictures are about 300 KB (web) plus about 1–2 MB (high-quality download, signed-in customers
only), stored on Netlify Blobs, which is included in your plan.
