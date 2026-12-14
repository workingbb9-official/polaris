import init, { Simulation } from "../pkg/polaris_sim.js";
import { Mode, uiState } from "./uiState.js";
import { nodeRenderer } from "./nodeRenderer.js";
import { scriptRunner } from "./scriptRunner.js";

let sim = null;
let timerId = null;
let resizeTimer = null;

async function run() {
    await init();
    sim = new Simulation();
    nodeRenderer.resizeCanvas();
    initEventListeners();
}

function initEventListeners() {
    const tick = document.getElementById("tick");
    tick.addEventListener("click", handleTickClick);

    const spawn = document.getElementById("spawn");
    spawn.addEventListener("click", handleSpawnClick);

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleWindowResize)

    const canvas = document.getElementById("canvas");
    canvas.addEventListener("click", handleCanvasClick);

    document.body.addEventListener("click", handleDocumentClick);

    const info = document.getElementById("info-display");
    info.addEventListener("click", handleInfoClick);

    const confirmConfig = document.getElementById("confirm-config-btn");
    confirmConfig.addEventListener("click", handleConfirmConfig);

    const cancelConfig = document.getElementById("cancel-config-btn");
    cancelConfig.addEventListener("click", handleCancelConfig);
}

function handleTickClick() {
    if (uiState.mode === Mode.Spawning || uiState.mode === Mode.SendingHello) {
        return;
    }

    if (timerId !== null) {
        nodeRenderer.stopTicking();
        clearInterval(timerId);
        timerId = null;
        return;
    }

    timerId = setInterval(() => {
        const events = JSON.parse(sim.tick(10));

        if (uiState.mode === Mode.Selected) {
            const json = sim.node_info(uiState.selectedNodeId);
            const data = JSON.parse(json);
            nodeRenderer.selectNode(nodeRenderer.selectedDom, data.id, data.uptime, data.peers);
        }

        handleSimEvents(events);
        dispatchEvents(events);

        uiState.increaseUptime(10);
        nodeRenderer.displayUptime(uiState.uptime);
        scriptRunner.runScripts(
            (id) => JSON.parse(sim.node_info(id)),
        );
    }, 1000);

    nodeRenderer.startTicking();
}

function handleSpawnClick() {
    if (uiState.mode === Mode.Selected) {
        uiState.deselectNode();
        nodeRenderer.deselectNode();

    }

    if (uiState.mode === Mode.Default) {
        uiState.startConfiguring();
        nodeRenderer.showConfigPage();
    }

}

function handleConfirmConfig() {
    if (uiState.mode !== Mode.Configuring) {
        return;
    }

    const raw = document.getElementById("node-heartbeat-input").value;
    const heartbeat = parseInt(raw, 10);

    if (isNaN(heartbeat) || heartbeat < 0) {
        document.getElementById("node-heartbeat-input").value = 1000;
        return;
    }

    const scriptText = document.getElementById("node-script-input").value.trim();
    if (scriptText === "") {
        uiState.startSpawning(heartbeat, null);
    } else {
        console.log(`Node script: ${scriptText}`);
        uiState.startSpawning(heartbeat, scriptText);
    }

    nodeRenderer.spawnPreview();
    nodeRenderer.hideConfigPage();
}

function handleCancelConfig() {
    if (uiState.mode !== Mode.Configuring) {
        return;
    }

    uiState.cancelConfiguring();
    nodeRenderer.hideConfigPage();
}

function handleMouseMove(e) {
    if (uiState.mode === Mode.Spawning) {
        nodeRenderer.movePreview(e.clientX, e.clientY);
    }
}

function handleKeyDown(e) {
    if (e.key === "Escape") {
        if (uiState.mode === Mode.Spawning) {
            uiState.cancelSpawning();
            nodeRenderer.removePreview();
        }
    }
}

function handleCanvasClick(e) {
    if (uiState.mode === Mode.Spawning) {
        const newNodeId = sim.total_nodes();
        nodeRenderer.placePreview(newNodeId);
        sim.spawn_node(e.clientX, e.clientY, uiState.currentConfig.heartbeat);

        const userCode = uiState.currentConfig.script;
        if (userCode) {
            scriptRunner.setNodeScript(newNodeId, userCode);
        }

        uiState.createNode();
    } else {
        uiState.deselectNode();
        nodeRenderer.deselectNode();
    }
}

function handleDocumentClick(e) {
    const node = e.target.closest(".node");
    if (!node) {
        return;
    }

    switch (uiState.mode ) {
        case Mode.Default:
            // fallthrough
        case Mode.Selected:
            const nodeId = parseInt(node.dataset.id, 10);

            const json = sim.node_info(nodeId);
            const data = JSON.parse(json);

            uiState.selectNode(data.id);
            nodeRenderer.selectNode(node, data.id, data.uptime, data.peers);
            break;
        case Mode.SendingHello:
            const targetNodeId = parseInt(node.dataset.id, 10);

            sim.send_hello(uiState.selectedNodeId, targetNodeId);
            uiState.endHello();
            nodeRenderer.endHello();

            const [x1, y1] = sim.node_position(uiState.selectedNodeId);
            const [x2, y2] = sim.node_position(targetNodeId);

            nodeRenderer.sendPacket(x1, y1, x2, y2);
            break;
        case Mode.Spawning:
            break;
    }
}

function handleInfoClick(e) {
    if (uiState.mode !== Mode.Selected) {
        return;
    }

    if (e.target.id === "send") {
        uiState.startHello();
        nodeRenderer.startHello();
    }
}

function handleSimEvents(events) {
    for (const event of events) {
        switch (event.type) {
            case "WelcomePacketSent":
                nodeRenderer.sendPacketBetweenNodes(
                    event.sender,
                    event.receiver,
                    (x1, y1, x2, y2) => {
                        nodeRenderer.drawLineBetween(x1, y1, x2, y2);
                    }
                );
                break;
            case "HeartbeatPacketSent":
                nodeRenderer.sendPacketBetweenNodes(
                    event.sender,
                    event.receiver,
                );
                break;
            default:
                break;
        }
    }
}

function getTargetNodeIdFromEvent(event) {
    switch (event.type) {
        case "WelcomePacketSent":
        case "HeartbeatPacketSent":
            return event.sender;
        case "PeerDiscovered":
        case "PeerTimedOut":
        case "DataReceived":
            return event.node;
        default:
            return null;
    }
}

function dispatchEvents(events) {
    for (const event of events) {
        const targetNodeId = getTargetNodeIdFromEvent(event);
        if (targetNodeId !== null) {
            console.log("Dispatching event to node", targetNodeId, ":", event);
        }
    }
}

function handleWindowResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        nodeRenderer.redrawLines();
        nodeRenderer.repositionNodes();
    }, 100);
}

run();
