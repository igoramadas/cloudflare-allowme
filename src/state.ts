// Cloudflare AllowMe: State

/**
 * In-memory service state. Persisted to storage when running on Cloudflare Workers.
 */
const state = {
    // Failed authentication count by IP. Please note that this is related to
    // the AllowMe service itself, and NOT the Cloudflare IP list.
    failedIps: {} as {[ip: string]: number},
    // IPs banned due to failed authentication.
    bannedIps: {} as {[ip: string]: Date},
    // IPs will be removed from the allowme list only if they haven't been
    // pinged for a certain amount of time.
    ipTimestamp: {} as {[ip: string]: number}
}

export default state
