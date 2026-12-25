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

/** The nine tools as data, from the contract that /mcp serves. The title is made from the name, since the server publishes none. */
export function publishedTools(): PublishedTool[] {
  return (Object.keys(TOOLS) as ToolName[]).map((name) => {
    const { description, input, output } = TOOLS[name];
    const words = name.replaceAll('_', ' ');
    return { name, title: words[0]!.toUpperCase() + words.slice(1), description, input: fieldsOf(input, 'input'), output: fieldsOf(output, 'output') };
  });
}
