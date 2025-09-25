#!/usr/bin/env node

import { Anthropic } from "@anthropic-ai/sdk";
import dotenv from "dotenv";

dotenv.config();

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const SERVER_URL = "http://localhost:3000/mcp";

async function testConnection() {
  console.log("=== MCP Client Connection Demo ===\n");
  
  // Test 1: Check if GraphQL MCP server is running
  console.log("1. Testing GraphQL MCP Server Connection...");
  try {
    const response = await fetch(SERVER_URL, {
      method: 'POST',
      headers: {
        'Accept': 'application/json, text/event-stream',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'demo-client', version: '1.0.0' }
        },
        id: 1
      })
    });
    
    if (response.ok) {
      const result = await response.json();
      console.log("GraphQL MCP Server is running!");
      console.log("   Server Info:", result.result?.serverInfo);
    } else {
      console.log("GraphQL MCP Server connection failed:", response.status, response.statusText);
      return;
    }
  } catch (error) {
    console.log("Cannot connect to GraphQL MCP Server:", error.message);
    console.log("   Make sure the server is running: npm run start:dev");
    return;
  }
  
  // Test 2: List available tools
  console.log("\n2. Getting available tools...");
  try {
    const response = await fetch(SERVER_URL, {
      method: 'POST',
      headers: {
        'Accept': 'application/json, text/event-stream',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'tools/list',
        params: {},
        id: 2
      })
    });
    
    const result = await response.json();
    const tools = result.result?.tools || [];
    console.log("Available tools:", tools.map(t => t.name).join(", "));
  } catch (error) {
    console.log("Failed to get tools:", error.message);
  }
  
  // Test 3: List available prompts
  console.log("\n3. Getting available prompts...");
  try {
    const response = await fetch(SERVER_URL, {
      method: 'POST',
      headers: {
        'Accept': 'application/json, text/event-stream',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'prompts/list',
        params: {},
        id: 3
      })
    });
    
    const result = await response.json();
    const prompts = result.result?.prompts || [];
    console.log("Available prompts:", prompts.map(p => p.name).join(", "));
  } catch (error) {
    console.log("Failed to get prompts:", error.message);
  }
  
  // Test 4: Get the employeeCountPrompt
  console.log("\n4. Testing employeeCountPrompt...");
  try {
    const response = await fetch(SERVER_URL, {
      method: 'POST',
      headers: {
        'Accept': 'application/json, text/event-stream',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'prompts/get',
        params: { name: 'employeeCountPrompt', arguments: {} },
        id: 4
      })
    });
    
    const result = await response.json();
    if (result.result?.messages?.[0]?.content?.text) {
      console.log("employeeCountPrompt retrieved successfully!");
      console.log("   Prompt length:", result.result.messages[0].content.text.length, "characters");
    } else {
      console.log("Failed to get employeeCountPrompt");
    }
  } catch (error) {
    console.log("Failed to get prompt:", error.message);
  }
  
  // Test 5: Test Claude integration
  console.log("\n5. Testing Claude integration...");
  if (!ANTHROPIC_API_KEY) {
    console.log("ANTHROPIC_API_KEY not found in .env file");
    return;
  }
  
  try {
    const anthropic = new Anthropic({ apiKey: ANTHROPIC_API_KEY });
    
    // Test without prompt
    console.log("   Testing WITHOUT prompt:");
    const response1 = await anthropic.messages.create({
      model: "claude-3-5-sonnet-20241022",
      max_tokens: 200,
      messages: [{
        role: "user",
        content: "How many people are employed? Generate a GraphQL query."
      }]
    });
    
    console.log("   Response:", response1.content[0].text.substring(0, 100) + "...");
    
    // Test with prompt
    console.log("\n   Testing WITH employeeCountPrompt:");
    const promptResponse = await fetch(SERVER_URL, {
      method: 'POST',
      headers: {
        'Accept': 'application/json, text/event-stream',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'prompts/get',
        params: { name: 'employeeCountPrompt', arguments: {} },
        id: 5
      })
    });
    
    const promptResult = await promptResponse.json();
    const promptContent = promptResult.result?.messages?.[0]?.content?.text;
    
    if (promptContent) {
      const response2 = await anthropic.messages.create({
        model: "claude-3-5-sonnet-20241022",
        max_tokens: 200,
        messages: [
          { role: "user", content: promptContent },
          { role: "user", content: "How many people are employed? Generate a GraphQL query." }
        ]
      });
      
      console.log("   Response:", response2.content[0].text.substring(0, 100) + "...");
    }
    
    console.log("Claude integration working!");
    
  } catch (error) {
    console.log("Claude integration failed:", error.message);
  }
  
  console.log("\n=== Demo Complete ===");
  console.log("All systems working! You can now run: npm start");
}

testConnection().catch(console.error);
