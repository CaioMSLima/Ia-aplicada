import { tool } from "@langchain/core/tools";

import csvToJSON from "csvtojson";
import { z } from "zod/v3";

export function getCsvToJSONTool() {
    return tool(
        async ({ csvText }) => {
            const result =  await csvToJSON().fromString(csvText);
            console.log('[getCsvToJSONTool] conversion result finished:', result.length, 'records');

            return JSON.stringify(result);
        },
        {
            name: 'csv_to_json',
            description: 'Convert CSV text to JSON format',
            schema: z.object({
                csvText: z.string().describe('The CSV text to convert to JSON format'),
            })
        }
    )
}