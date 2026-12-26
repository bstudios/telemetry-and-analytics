# Bithell Studios Telemetry & Analytics Platform

This project allows us to collect telemetry andd display analytics from our open-source applications, in order to better understand how our users are using our software and its reach and impact.

The project runs under the following privacy principles:

- Like the applications themselves, this application is fully open-source and the code is available for anyone to inspect and audit.
- We do not collect any personally identifiable information about users of our projects.
- Those self-hosting projects can opt-out of telemetry collection at any time.


## This project

This is a [React Router](https://reactrouter.com) project (the successor to Remix), which is a framework for building server-rendered React applications. It runs on [Cloudflare Workers](https://workers.cloudflare.com/) with their D1 database, which allows us to run the application on the edge with minimal latency - essential for telemetry collection.

It uses [Mantine](https://mantine.dev/) for UI components, and [Drizzle](https://orm.drizzle.team/) for database management.

The Worker, its bindings and its custom domain are configured in [`cloudflare.config.ts`](./cloudflare.config.ts), and the project is developed, built and deployed with the [Cloudflare CLI (`cf`)](https://developers.cloudflare.com/cf/).

It is [MIT licensed](./LICENSE).

### Development

You will need Node.js 22.22 or later.

```sh
npm install

# create the local D1 database and apply the migrations to it
npm run d1:local:init

# start the dev server, which runs the app in the Workers runtime
npm run dev
```

Local development only ever uses a local simulation of the database (stored in `.cloudflare/state`). While the dev server is running you can browse it at `/cdn-cgi/local/explorer`. To wipe it and start again, run `npm run d1:local:reset`.

Other useful scripts:

| Script | Purpose |
| --- | --- |
| `npm run typecheck` | Generate the binding and route types, then type check |
| `npm run lint` | Lint with ESLint |
| `npm run build` | Production build into `.cloudflare/output` |
| `npm run migrations:gen` | Generate a migration after adjusting the schema in `app/db/schema` |
| `npm run migrations:check` | Check the migrations are consistent |

### Deployment

Builds, deployments and database migrations are run by [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/), Cloudflare's CI, which is connected to this repository. There are no GitHub Actions.

| | Production (pushes to `main`) | Previews (every other branch) |
| --- | --- | --- |
| Build command | `npm run ci:build:production` | `npm run ci:build:preview` |
| Deploy command | `npx cf deploy --prebuilt` | `npx cf previews deploy` |
| Database | `bithellstudios-telemetry-analytics-prod` | `bithellstudios-telemetry-analytics-preview` |

- **Production**: the app is built, any new migrations are applied to the production database, and then the build is deployed. The build command refuses to run for any branch other than `main`, so that a branch can never be deployed to production by mistake (ie by retrying one of its builds).
- **Previews**: any new migrations on the branch are applied to the preview database, then a [Worker Preview](https://developers.cloudflare.com/workers/previews/) is deployed and its URL is commented on the pull request. All previews share the one preview database, so if branches end up with conflicting migrations it can be dropped and rebuilt from the current branch with `npm run d1:preview:reset` (after `npx cf auth login`).

These commands are set on the Worker in the Cloudflare dashboard under **Settings** > **Build**. The API token that Workers Builds uses needs the **D1: Edit** permission as well as the defaults, in order to apply migrations.
