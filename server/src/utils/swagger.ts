import swaggerJsdoc from 'swagger-jsdoc';

const port = process.env.PORT || 5010;

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Zigma-Alpha Investment Management API',
      version: '1.0.0',
      description:
        'Zigma-Alpha IMS — portfolios, funds, NAV, investors & accounting. Authorize with Bearer JWT from POST /api/v1/auth/login.'
    },
    servers: [{ url: `http://localhost:${port}`, description: 'Local development' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      }
    },
    security: [{ bearerAuth: [] }],
    tags: [
      { name: 'Auth' },
      { name: 'Users' },
      { name: 'RBAC' },
      { name: 'Audit' },
      { name: 'Dashboard' }
    ],
    paths: {
      '/health': {
        get: {
          tags: ['Dashboard'],
          security: [],
          summary: 'Health check',
          responses: { '200': { description: 'OK' } }
        }
      },
      '/api/v1/auth/login': {
        post: {
          tags: ['Auth'],
          security: [],
          summary: 'Login with username and password',
          responses: { '200': { description: 'Session payload' } }
        }
      },
      '/api/v1/auth/me': {
        get: {
          tags: ['Auth'],
          summary: 'Current authenticated user',
          responses: { '200': { description: 'User profile' } }
        }
      },
      '/api/v1/users': {
        get: {
          tags: ['Users'],
          summary: 'List users',
          responses: { '200': { description: 'User list' } }
        }
      },
      '/api/v1/rbac/roles': {
        get: {
          tags: ['RBAC'],
          summary: 'List roles',
          responses: { '200': { description: 'Role list' } }
        }
      },
      '/api/v1/audit': {
        get: {
          tags: ['Audit'],
          summary: 'List audit logs',
          responses: { '200': { description: 'Audit log list' } }
        }
      }
    }
  },
  apis: ['./src/routes/*.ts', './src/app.ts']
};

export const swaggerSpec = swaggerJsdoc(options);
