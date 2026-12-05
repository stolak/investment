export type AuthUser = {
  id: string;
  organisationId: string;
  username: string;
  fullName: string;
  role: string;
  email?: string | null;
  department?: string | null;
  permissions?: string[];
};

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
