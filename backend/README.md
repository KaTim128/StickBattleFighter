# backend

The server side of Stickman Arena lives in [`worker/`](worker/): a Cloudflare Worker with one Durable Object per online room (authoritative fight simulation) and the admin publishing routes that commit reviewed configuration to this repository. See [`worker/README.md`](worker/README.md) for local testing, secrets and deployment. Nothing is deployed without the owner's approval; secrets are never committed.
