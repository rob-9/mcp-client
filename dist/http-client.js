import { Anthropic } from "@anthropic-ai/sdk";
import readline from "readline/promises";
import dotenv from "dotenv";
dotenv.config();
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
if (!ANTHROPIC_API_KEY) {
    throw new Error("Need to set ANTHROPIC_API_KEY in .env file");
}
class HTTPMCPClient {
    anthropic;
    serverUrl = "";
    availableTools = [];
    availablePrompts = [];
    httpHeaders = {};
    constructor() {
        this.anthropic = new Anthropic({
            apiKey: ANTHROPIC_API_KEY,
        });
        // Set default headers for your account
        this.httpHeaders = {
            "businessId": "2ab541b0-4105-42d1-b97e-8394591e7407",
            "userId": "c0f2b816-ee74-47d3-a83e-75363adbf163",
            "planId": "2c891bdd-caf0-4ca7-85dd-8b4ec77a6fdf",
            "userRole": "OWNER"
        };
    }
    setHttpHeaders(headers) {
        this.httpHeaders = headers;
        console.log("HTTP headers set:", Object.keys(headers).join(", "));
    }
    validatePromptUsage(promptName, query) {
        console.log(`\n🔍 Validating prompt usage for: ${promptName}`);
        if (promptName === "employeeCount") {
            // Check if using aggregations (updated to match your new prompt)
            if (query.includes("totalCount") || query.includes("aggregation") || query.includes("SUM") || query.includes("aggregator")) {
                console.log("✅ Good: Using GraphQL aggregations as recommended in the prompt");
            }
            else {
                console.log("⚠️  Warning: Not using aggregations. The prompt shows to use 'aggregation' with 'aggregator: SUM' and 'totalCount'.");
            }
        }
        else if (promptName === "createEmployee") {
            // Check if using createEmployee mutation
            if (query.includes("createEmployee")) {
                console.log("✅ Good: Using createEmployee mutation as recommended");
            }
            else {
                console.log("⚠️  Warning: Not using createEmployee mutation. Check the prompt structure.");
            }
        }
    }
    async connectToServer(serverUrl) {
        try {
            console.log("Connecting to MCP server via HTTP...");
            this.serverUrl = serverUrl;
            // Test connection
            const initResponse = await this.makeMCPRequest('initialize', {
                protocolVersion: '2024-11-05',
                capabilities: {},
                clientInfo: { name: 'http-mcp-client', version: '1.0.0' }
            });
            console.log("Connected to:", initResponse.result?.serverInfo);
            console.log("Using account headers:", Object.keys(this.httpHeaders).join(", "));
            // Get available tools
            const toolsResponse = await this.makeMCPRequest('tools/list', {});
            this.availableTools = toolsResponse.result?.tools || [];
            // Get available prompts
            const promptsResponse = await this.makeMCPRequest('prompts/list', {});
            this.availablePrompts = promptsResponse.result?.prompts || [];
            console.log("Available tools:", this.availableTools.map(t => t.name));
            console.log("Available prompts:", this.availablePrompts.map(p => p.name));
        }
        catch (error) {
            console.log("Failed to connect:", error.message);
            throw error;
        }
    }
    async makeMCPRequest(method, params, id = 1) {
        const response = await fetch(this.serverUrl, {
            method: 'POST',
            headers: {
                'Accept': 'application/json, text/event-stream',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                method,
                params,
                id
            })
        });
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        const result = await response.json();
        if (result.error) {
            throw new Error(`MCP Error: ${result.error.message}`);
        }
        return result;
    }
    async getPrompt(promptName) {
        try {
            const response = await this.makeMCPRequest('prompts/get', {
                name: promptName,
                arguments: {}
            });
            return response.result;
        }
        catch (error) {
            console.log(`Couldn't get prompt ${promptName}:`, error.message);
            return null;
        }
    }
    async callTool(toolName, args) {
        try {
            const response = await this.makeMCPRequest('tools/call', {
                name: toolName,
                arguments: args
            });
            return response.result;
        }
        catch (error) {
            console.log(`Tool call failed:`, error.message);
            return null;
        }
    }
    async processQuery(query, usePrompt) {
        let messages = [];
        // Add prompt if specified
        if (usePrompt) {
            const prompt = await this.getPrompt(usePrompt);
            if (prompt && prompt.messages) {
                // Convert prompt messages to the correct format
                for (const msg of prompt.messages) {
                    if (msg.content && typeof msg.content === 'object' && msg.content.text) {
                        messages.push({
                            role: msg.role,
                            content: msg.content.text
                        });
                    }
                    else if (typeof msg.content === 'string') {
                        messages.push({
                            role: msg.role,
                            content: msg.content
                        });
                    }
                }
            }
            // Add prompt-specific system instruction
            let systemInstruction = "";
            if (usePrompt === "employeeCount") {
                systemInstruction = `CRITICAL: You MUST use the execute-query tool with GraphQL aggregations. Use the exact query structure shown above. DO NOT fetch all records and count them manually. Use totalCount or aggregation fields.`;
            }
            else if (usePrompt === "createEmployee") {
                systemInstruction = `CRITICAL: You MUST use the execute-query tool with the createEmployee mutation. Use the exact input structure shown above. Include ALL required fields.`;
            }
            else {
                systemInstruction = `IMPORTANT: You MUST use the execute-query tool to get data. Follow the GraphQL structure shown in the prompt above.`;
            }
            messages.push({
                role: "user",
                content: systemInstruction
            });
        }
        messages.push({
            role: "user",
            content: query,
        });
        console.log(`\nProcessing query: "${query}"`);
        if (usePrompt) {
            console.log(`Using prompt: ${usePrompt}`);
        }
        console.log(JSON.stringify(messages));
        const response = await this.anthropic.messages.create({
            model: "claude-3-5-sonnet-20241022",
            max_tokens: 1000,
            messages,
            tools: this.availableTools.map(tool => ({
                name: tool.name,
                description: tool.description,
                input_schema: tool.inputSchema
            })),
        });
        const finalText = [];
        const toolResults = [];
        for (const content of response.content) {
            if (content.type === "text") {
                finalText.push(content.text);
            }
            else if (content.type === "tool_use") {
                const toolName = content.name;
                const toolArgs = content.input;
                console.log(`Calling tool: ${toolName}`);
                console.log(`Tool args:`, JSON.stringify(toolArgs, null, 2));
                // Validate prompt usage if a prompt was specified
                if (usePrompt && toolName === "execute-query" && toolArgs?.query && typeof toolArgs.query === 'string') {
                    this.validatePromptUsage(usePrompt, toolArgs.query);
                }
                // Add HTTP headers to tool call
                const toolArgsWithHeaders = {
                    ...toolArgs,
                    httpHeaders: this.httpHeaders
                };
                const result = await this.callTool(toolName, toolArgsWithHeaders);
                if (result) {
                    toolResults.push(result);
                    finalText.push(`[Tool ${toolName} executed successfully]`);
                    // Add tool result to conversation
                    messages.push({
                        role: "user",
                        content: `Tool result: ${JSON.stringify(result.content)}`,
                    });
                    // Get follow-up response from Claude
                    const followUpResponse = await this.anthropic.messages.create({
                        model: "claude-3-5-sonnet-20241022",
                        max_tokens: 1000,
                        messages,
                    });
                    if (followUpResponse.content[0].type === "text") {
                        finalText.push(followUpResponse.content[0].text);
                    }
                }
            }
        }
        return finalText.join("\n");
    }
    async testEmployeeCountScenario() {
        console.log("\nTesting Employee Count Scenario");
        console.log("=".repeat(50));
        try {
            console.log("\n1. Testing WITHOUT prompt (should be inefficient):");
            const resultWithoutPrompt = await this.processQuery("How many people are employed?");
            console.log("Result:", resultWithoutPrompt);
            console.log("\n2. Testing WITH employeeCount (should use aggregations):");
            const resultWithPrompt = await this.processQuery("How many people are employed?", "employeeCount");
            console.log("Result:", resultWithPrompt);
            console.log("\n3. Testing department count with prompt:");
            const resultDept = await this.processQuery("How many employees are in the Engineering department?", "employeeCount");
            console.log("Result:", resultDept);
        }
        catch (error) {
            console.log("Test scenario failed:", error.message);
            console.log("This might be due to server connection issues.");
        }
    }
    async chatLoop() {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
        });
        try {
            console.log("\nHTTP MCP Client Started!");
            console.log("Available commands:");
            console.log("  - 'test' - Run the employee count test scenario");
            console.log("  - 'prompt <name>' - Use a specific prompt for next query");
            console.log("  - 'headers <json>' - Set HTTP headers for GraphQL requests");
            console.log("  - 'tools' - List available tools");
            console.log("  - 'prompts' - List available prompts");
            console.log("  - 'quit' - Exit");
            console.log("  - Any other text - Send as query to the system");
            let currentPrompt;
            while (true) {
                const message = await rl.question("\nQuery: ");
                if (message.toLowerCase() === "quit") {
                    break;
                }
                else if (message.toLowerCase() === "test") {
                    await this.testEmployeeCountScenario();
                }
                else if (message.toLowerCase() === "tools") {
                    console.log("Available tools:", this.availableTools.map(t => `- ${t.name}: ${t.description}`).join("\n"));
                }
                else if (message.toLowerCase() === "prompts") {
                    console.log("Available prompts:", this.availablePrompts.map(p => `- ${p.name}: ${p.description}`).join("\n"));
                }
                else if (message.startsWith("headers ")) {
                    try {
                        const headersJson = message.substring(8);
                        const headers = JSON.parse(headersJson);
                        this.setHttpHeaders(headers);
                    }
                    catch (error) {
                        console.log("Invalid JSON format. Example: headers {\"Authorization\": \"Bearer token\"}");
                    }
                }
                else if (message.startsWith("prompt ")) {
                    const promptName = message.substring(7);
                    if (this.availablePrompts.find(p => p.name === promptName)) {
                        currentPrompt = promptName;
                        console.log(`Using prompt: ${promptName}`);
                    }
                    else {
                        console.log(`Prompt '${promptName}' not found. Available prompts:`, this.availablePrompts.map(p => p.name).join(", "));
                    }
                }
                else {
                    const response = await this.processQuery(message, currentPrompt);
                    console.log("\n" + response);
                }
            }
        }
        finally {
            rl.close();
        }
    }
}
async function main() {
    const mcpClient = new HTTPMCPClient();
    try {
        console.log("Attempting to connect to GraphQL MCP server...");
        await mcpClient.connectToServer("http://localhost:3000/mcp");
        console.log("Connected successfully!");
        await mcpClient.chatLoop();
    }
    catch (error) {
        console.log("\nCould not connect to MCP server.");
        console.log("Error details:", error.message);
        console.log("\nMake sure:");
        console.log("1. GraphQL MCP server is running on http://localhost:3000");
        console.log("2. MCP endpoint is available at /mcp");
        console.log("3. Server accepts the connection protocol");
    }
    finally {
        process.exit(0);
    }
}
main();
