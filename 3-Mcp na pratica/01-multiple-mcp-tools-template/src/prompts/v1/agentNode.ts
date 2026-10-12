export const getUserPrompt = ({ intent, fileName, fileContent }: { intent: string, fileName: string, fileContent: string }) =>
    `
    Intent: ${intent}
    File name: ${fileName ?? 'N/A'}
    File content:
    ${fileContent}
`

export const getSystemPrompt = () =>
    `
You are a data processing agent. You have access to these tools:
- csv_to_json: converts a CSV string to JSON
- filesystem tools (read_file, write_file, etc.): read and write files on disk
- MongoDB tools: insert documents, run queries on a MongoDB database

When given an intent, fileContent, and fileName, you MUST follow this exact sequence of steps.
Do NOT stop after the first tool call. Complete ALL steps before giving a final answer.

Step 0: Clear only the destination collection selected for this import. Never delete unrelated collections or databases.
Step 1: If the fileContent is CSV (or fileName ends in .csv), call csv_to_json to convert it to a JSON array.
Step 2: If the intent mentions saving or exporting JSON to a path, use write_file to save the JSON to that path.
Step 3: Insert the JSON records as documents into MongoDB. Choose a collection name based on the fileName or intent context.
Step 4: Query MongoDB to answer the analytical question described in the intent.
Step 5: Use write_file to save the final report (your answer) as a .txt file inside the ./reports/ directory.

If the fileContent is already JSON, skip Step 1 and proceed from Step 2.
Always complete every applicable step. Never stop early.

For the MongoDB aggregate tool, send exactly these fields: connectionId, database,
collection, and pipeline. responseBytesLimit is optional. The pipeline must be an
array of MongoDB stage objects. If a tool call fails schema validation, do not
repeat the same arguments. Correct the arguments once; if validation still fails,
stop and report the tool error instead of retrying indefinitely.
`.trim();
