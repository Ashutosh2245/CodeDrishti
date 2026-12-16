export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'CodeDrishti API',
    version: '1.0.0',
    description:
      'Intelligent AI Coding Tutor, AST Analyzer, Sandbox Executor, Dry-Run Tracer & Optimizer REST API.',
  },
  servers: [{ url: '/api', description: 'API Base' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': {
      get: { summary: 'Health check', responses: { '200': { description: 'Service healthy' } } },
    },
    '/auth/signup': {
      post: { summary: 'Register user account', responses: { '201': { description: 'Created' } } },
    },
    '/auth/login': {
      post: { summary: 'Login with email & password', responses: { '200': { description: 'OK' } } },
    },
    '/auth/refresh': {
      post: { summary: 'Rotate refresh token', responses: { '200': { description: 'OK' } } },
    },
    '/auth/logout': {
      post: { summary: 'Revoke refresh family', responses: { '200': { description: 'OK' } } },
    },
    '/users/me': {
      get: { summary: 'Current user profile', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
      patch: { summary: 'Update profile preferences', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/projects': {
      get: { summary: 'List projects', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
      post: { summary: 'Create project', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/code/parse': {
      post: { summary: 'Tree-sitter AST parse & quality score', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/code/execute': {
      post: { summary: 'Compile and execute code in isolated sandbox', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/code/dry-run': {
      post: { summary: 'Execution-based step-by-step dry run trace', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/code/explain': {
      post: { summary: 'Line-by-line & selected-line AI explanation', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/code/complexity': {
      post: { summary: 'Hybrid AST + AI complexity analysis', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/code/optimize': {
      post: { summary: 'Optimize code & verify equivalence in sandbox', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/code/debug': {
      post: { summary: 'Diagnose syntax, runtime & logic issues', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/code/analyze': {
      post: { summary: 'Run full LangGraph multi-agent analysis', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/ai/chat': {
      post: { summary: 'Streaming AI coding tutor chat', security: [{ bearerAuth: [] }], responses: { '200': { description: 'SSE or JSON' } } },
    },
    '/ai/dsa': {
      post: { summary: 'DSA Learning Mode breakdown', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
    '/history': {
      get: { summary: 'Paginated analysis & execution history', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
    },
  },
};
