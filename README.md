### Setup

First install the dependencies:
```bash
npm install
```

Build the project:
```bash
npm run build
```

### Running the Client

This connects to a GraphQL MCP server at `http://localhost:3000/mcp`

1. **Set up your API key:**
   ```bash
   echo "ANTHROPIC_API_KEY=your_api_key_here" > .env
   ```

2. **Start your GraphQL MCP server first:**
   ```bash
   # In your GraphQL project directory
   npm run start:dev
   ```

3. **Test the connection (optional):**
   ```bash
   npm run demo
   ```

4. **Run this client:**
   ```bash
   npm start
   ```

#### Available Commands

- `test` - Run the employee count test scenario from GitHub ticket
- `prompt <name>` - Use a specific prompt (e.g., `prompt employeeCountPrompt`)
- `How many people are employed?` - Test the actual query
- `quit` - Exit the client

#### Test Scenario

The client tests whether MCP prompts guide LLMs to generate efficient GraphQL queries:

- **Without prompt:** Should generate inefficient query (fetch all employees, then count)
- **With `employeeCountPrompt`:** Should generate efficient query (`employees(aggregations: "id", SUM)`)

#### Server

This is optional. This command will bring up the web browser which shows all tools, resources and prompts.

`cd $SERVER_PATH`

`npx @modelcontextprotocol/inspector node dist/http-client.js`
