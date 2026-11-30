// Cloudflare AllowMe

import * as server from "./server"
import {setup} from "./setup"
import logger from "anyhow"

/**
 * Main execution.
 */
const run = async () => {
    try {
        await setup()

        server.prepare()
        server.start()
    } catch (ex) {
        logger.error("Index.run", ex)
        process.exit(1)
    }
}

run()
