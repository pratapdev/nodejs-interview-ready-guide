// Course manifest: one entry per chapter. `file` is set once the chapter is built (by /next).
// day = position in the 7-day plan (0 = before you start).
window.MANIFEST = [
  { id: "ch00", day: 0, title: "Start Here: Welcome to TaskFlow", file: "ch00-start-here.js" },
  { id: "ch01", day: 1, title: "JavaScript Bridge for Backend", file: "ch01-js-bridge.js" },
  { id: "ch02", day: 1, title: "Node.js Architecture & the Event Loop", file: "ch02-event-loop.js" },
  { id: "ch03", day: 2, title: "Core APIs: fs, path, events, Buffers & Streams", file: "ch03-core-apis.js" },
  { id: "ch04", day: 2, title: "npm, Modules & TypeScript for Node", file: "ch04-npm-modules-ts.js" },
  { id: "ch05", day: 2, title: "HTTP & REST API Design", file: "ch05-http-rest.js" },
  { id: "ch06", day: 3, title: "Express Fundamentals (Express 5)", file: "ch06-express.js" },
  { id: "ch07", day: 3, title: "Clean REST API: TaskFlow Task Manager", file: "ch07-clean-api.js" },
  { id: "ch08", day: 4, title: "SQL Databases & Persistence", file: "ch08-sql.js" },
  { id: "ch09", day: 4, title: "MongoDB & Mongoose Lab", file: "ch09-mongodb.js" },
  { id: "ch10", day: 4, title: "Authentication & Authorization", file: "ch10-auth.js" },
  { id: "ch11", day: 4, title: "Node.js & Express Security", file: "ch11-security.js" },
  { id: "ch12", day: 5, title: "Testing & Debugging", file: "ch12-testing.js" },
  { id: "ch13", day: 5, title: "Performance, Scalability & Reliability", file: "ch13-performance.js" },
  { id: "ch14", day: 5, title: "Production Readiness & Deployment", file: "ch14-production.js" },
  { id: "ch15", day: 6, title: "React + Express Integration & Real-time", file: "ch15-react-express.js" },
  { id: "ch16", day: 6, title: "System Design Round & NestJS (for Angular devs)", file: "ch16-system-design-nest.js" },
  { id: "ch17", day: 7, title: "Question Bank, Mock Interviews & Final Revision", file: "ch17-final-revision.js" }
];
