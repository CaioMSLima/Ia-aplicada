/// https://github.com/mongodb-js/mongodb-mcp-server

export const getMongoDBTool = () => {
    return {
        mongodb: {
            transport: 'stdio' as const,
            command: 'npx',
            args: ['-y', 'mongodb-mcp-server@2.1.1'],
            env: {
                ...process.env,
                PATH: `${process.execPath.replace(/[\\/]node(?:\.exe)?$/i, '')}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH ?? ''}`,
                MDB_MCP_CONNECTION_STRING:
                    process.env.MONGODB_URI ?? 'mongodb://localhost:27017/dataprocessing',
            },
        }
    }
}
