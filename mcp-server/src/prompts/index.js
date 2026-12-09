import { registerPeoplePrompts } from './people.prompts.js';
import { registerBusinessPrompts } from './business.prompts.js';
import { registerInventoryPrompts } from './inventory.prompts.js';
import { registerProductionPrompts } from './production.prompts.js';

export function registerAllPrompts(server, services) {
  registerBusinessPrompts(server, services);
  registerInventoryPrompts(server, services);
  registerProductionPrompts(server, services);
  registerPeoplePrompts(server, services);
}
