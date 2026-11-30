// Cloudflare AllowMe: Worker entrypoint (runs the AllowMe service inside a Durable Object).

import {handleAsNodeRequest} from "cloudflare:node"
import {DurableObject} from "cloudflare:workers"
import * as cloudflare from "../../src/cloudflare"
import * as server from "../../src/server"
import settings from "../../src/settings"
import {setup} from "../../src/setup"
import state from "../../src/state"

type State = typeof state

/**
 * Durable Object that runs the AllowMe service and persists its state.
 */
export class AllowMe extends DurableObject<Env> {
    private ready?: Promise<void>
    private saved: string

    constructor(ctx: DurableObjectState, env: Env) {
        super(ctx, env)

        // Module state can outlive the Durable Object instance, so replace it with the stored state.
        const stored = ctx.storage.kv.get<State>("state")
        for (const key of Object.keys(state) as (keyof State)[]) {
            for (const ip of Object.keys(state[key])) delete state[key][ip]
            Object.assign(state[key], stored?.[key])
        }

        this.saved = JSON.stringify(state)
    }

    // Handle requests with the Express app.
    async fetch(request: Request): Promise<Response> {
        try {
            await this.prepare()
        } catch (ex) {
            console.error("AllowMe setup failed", ex)
            return new Response("Service unavailable", {status: 503})
        }

        server.authCleanup()

        try {
            return await handleAsNodeRequest(parseInt(settings.server.port), request)
        } finally {
            this.save()
        }
    }

    // Remove expired IPs from the Cloudflare list, along with old state.
    async cleanup(): Promise<void> {
        await this.prepare()
        server.authCleanup()

        // Reset the failed auth count of IPs that are not banned, so the stored state doesn't grow forever.
        for (const ip of Object.keys(state.failedIps)) {
            if (!state.bannedIps[ip]) delete state.failedIps[ip]
        }

        try {
            await cloudflare.cleanup()
        } finally {
            this.save()
        }
    }

    // Setup the service once, trying again on the next call if it fails.
    private prepare(): Promise<void> {
        this.ready ??= setup()
            .then(() => {
                server.prepare()
                server.start(false)
            })
            .catch((ex) => {
                this.ready = undefined
                throw ex
            })

        return this.ready
    }

    // Persist the state if it has changed.
    private save(): void {
        const current = JSON.stringify(state)
        if (current == this.saved) return

        try {
            this.ctx.storage.kv.put("state", state)
            this.saved = current
        } catch (ex) {
            console.error("AllowMe failed to save the state", ex)
        }
    }
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        return env.ALLOWME.getByName("allowme").fetch(request)
    },

    // Hourly cleanup of expired IPs.
    async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
        await env.ALLOWME.getByName("allowme").cleanup()
    }
}
