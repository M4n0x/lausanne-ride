// traffic layer — stub registered by the orchestrator (Wave 5, realism). Owner: traffic agent.
export default { name: 'traffic', async load() { return { stub: true, update() {}, dispose() {} }; } };
