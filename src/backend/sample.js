import { today } from '../../shared/schema.js';

const inDays = (n) => new Date(Date.parse(today()) + n * 86400000).toISOString().slice(0, 10);

/** Optional example records. They are flagged so they can be removed in one step. */
export const sampleRecords = () => ({
  tasks: [
    { title: 'Redesign the settings screen', category: 'UI Improvement', priority: 'High', status: 'In Progress', dueDate: inDays(2), tags: 'ui, settings', description: 'Group options into clear sections.' },
    { title: 'Add pagination to the orders API', category: 'New Feature', priority: 'Urgent', status: 'Not Started', dueDate: inDays(1), tags: 'api' },
    { title: 'Write the setup guide', category: 'Documentation', priority: 'Low', status: 'Completed', tags: 'docs' },
  ],
  bugs: [
    { title: 'Sidebar overlaps content on small screens', severity: 'High', status: 'Open', module: 'Layout', steps: '1. Open the app at 360px\n2. Open the menu', expected: 'Menu covers the page cleanly', actual: 'Content shows through' },
  ],
  updates: [
    { version: 'v1.2.0', title: 'Dashboard UI improvements', features: 'Added a new task management interface', improvements: 'Redesigned the dashboard\nImproved mobile navigation', fixes: 'Fixed sidebar responsiveness' },
  ],
  ideas: [
    { title: 'Keyboard shortcuts for common actions', category: 'New Feature', priority: 'Medium', status: 'Considering' },
  ],
  notes: [
    { title: 'React component checklist', tags: 'react', content: '## Before merging\n\n- [x] Loading state\n- [ ] Empty state\n\n```js\nconst [items, setItems] = useState([]);\n```\n' },
  ],
});
