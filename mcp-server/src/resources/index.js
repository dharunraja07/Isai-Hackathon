import { registerPeopleResources } from './people.resources.js';
import { registerBusinessResources } from './business.resources.js';
import { registerInventoryResources } from './inventory.resources.js';
import { registerOrderResources } from './orders.resources.js';
import { registerProductionResources } from './production.resources.js';

export function registerAllResources(server, services) {
  registerBusinessResources(server, services);
  registerOrderResources(server, services);
  registerInventoryResources(server, services);
  registerProductionResources(server, services);
  registerPeopleResources(server, services);
}
