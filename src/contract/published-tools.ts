import { z } from 'zod';
import { type ToolName, TOOLS } from './tools';

type JsonSchema = z.core.JSONSchema.JSONSchema;
/** One field as MCP publishes it: `schema` holds its type, limits, default and description. */
export type ToolField = { name: string; required: boolean; schema: JsonSchema };
export type PublishedTool = { name: ToolName; title: string; description: string; input: ToolField[]; output: ToolField[] };

function fieldsOf(shape: z.ZodType, io: 'input' | 'output'): ToolField[] {
  const { properties = {}, required = [] } = z.toJSONSchema(shape, { io });
  return Object.entries(properties).map(([name, schema]) => ({ name, required: required.includes(name), schema: schema as JsonSchema }));
}

/** The nine tools as data, from the contract that /mcp serves. */
export function publishedTools(): PublishedTool[] {
  return (Object.keys(TOOLS) as ToolName[]).map((name) => {
    const { title, description, input, output } = TOOLS[name];
    return { name, title, description, input: fieldsOf(input, 'input'), output: fieldsOf(output, 'output') };
  });
}
