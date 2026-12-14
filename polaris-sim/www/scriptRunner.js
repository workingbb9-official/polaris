export const scriptRunner = {
    eventHandlers: new Map(),

    setNodeScript(nodeId, userCode) {
        const listenersByEvent = new Map();
        this.eventHandlers.set(nodeId, listenersByEvent);

        const nodeAPI = {
            on(eventName, handler) {
                if (typeof eventName !== "string" || typeof handler !== "function") {
                    console.warn(
                        `Invalid arguments for on(): eventName must be a string and handler must be a function.`
                    );
                    return;
                }

                if (!listenersByEvent.has(eventName)) {
                    listenersByEvent.set(eventName, new Set());
                }

                listenersByEvent.get(eventName).add(handler);
            },
        };

        try {
            const runner = new Function("node", userCode);
            runner(nodeAPI);
            return true;
        } catch (error) {
            console.error(`User code failed for node ${nodeId}:`, error.message);
            return false;
        }
    },

    handleNodeEvent(nodeId, eventName, eventData) {
        const handlers = this.eventHandlers.get(nodeId)?.get(eventName);
        if (!handlers) {
            return;
        }

        for (const handler of handlers) {
            try {
                handler(eventData);
            } catch (error) {
                console.error(
                    `Error in event handler for node ${nodeId}, event ${eventName}:`,
                    error.message
                );
            }
        }
    },
};
