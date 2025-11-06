import { db, uploadsPath, coversPath } from './database';
import fs from 'fs';
import path from 'path';

// Types to match Supabase response structure
interface DatabaseResponse<T = any> {
  data: T | null;
  error: Error | null;
}

interface User {
  id: string;
  email: string;
  full_name?: string;
}

interface AuthSession {
  user: User | null;
}

// Simple auth state management
class LocalAuth {
  private currentUser: User | null = null;
  private listeners: ((user: User | null) => void)[] = [];

  constructor() {
    // Try to restore user from localStorage
    const savedUser = localStorage.getItem('local_auth_user');
    if (savedUser) {
      this.currentUser = JSON.parse(savedUser);
    }
  }

  getUser() {
    return this.currentUser;
  }

  async getSession(): Promise<DatabaseResponse<{ session: AuthSession | null }>> {
    return {
      data: {
        session: this.currentUser ? { user: this.currentUser } : null
      },
      error: null
    };
  }

  async signIn(email: string, password: string): Promise<DatabaseResponse<User>> {
    try {
      // Simple auth - check if user exists or create one
      let stmt = db.prepare('SELECT * FROM users WHERE email = ?');
      let user = stmt.get(email) as User;

      if (!user) {
        // Create new user
        const userId = this.generateId();
        stmt = db.prepare('INSERT INTO users (id, email, full_name) VALUES (?, ?, ?)');
        stmt.run(userId, email, email.split('@')[0]);
        
        user = { id: userId, email, full_name: email.split('@')[0] };
      }

      this.currentUser = user;
      localStorage.setItem('local_auth_user', JSON.stringify(user));
      this.notifyListeners(user);

      return { data: user, error: null };
    } catch (error) {
      return { data: null, error: error as Error };
    }
  }

  async signUp(email: string, password: string, options?: { data?: { full_name?: string } }): Promise<DatabaseResponse<User>> {
    return this.signIn(email, password); // Same as sign in for local
  }

  async signOut(): Promise<DatabaseResponse<null>> {
    this.currentUser = null;
    localStorage.removeItem('local_auth_user');
    this.notifyListeners(null);
    return { data: null, error: null };
  }

  onAuthStateChange(callback: (event: string, session: AuthSession | null) => void) {
    const listener = (user: User | null) => {
      callback(user ? 'SIGNED_IN' : 'SIGNED_OUT', user ? { user } : null);
    };
    this.listeners.push(listener);

    // Return unsubscribe function
    return {
      data: {
        subscription: {
          unsubscribe: () => {
            const index = this.listeners.indexOf(listener);
            if (index > -1) {
              this.listeners.splice(index, 1);
            }
          }
        }
      }
    };
  }

  private notifyListeners(user: User | null) {
    this.listeners.forEach(listener => listener(user));
  }

  private generateId(): string {
    return Math.random().toString(36).substr(2, 16);
  }
}

// Database operations
class LocalDatabase {
  // Books operations
  books() {
    return {
      select: (fields: string = '*') => {
        const queryBuilder = {
          eq: (field: string, value: any) => {
            const eqBuilder = {
              order: (orderField: string, options?: { ascending?: boolean, nullsFirst?: boolean }) => {
                const order = options?.ascending !== false ? 'ASC' : 'DESC';
                const stmt = db.prepare(`SELECT ${fields} FROM books WHERE ${field} = ? ORDER BY ${orderField} ${order}`);
                const results = stmt.all(value);
                return Promise.resolve({ data: results, error: null });
              },
              single: () => {
                const stmt = db.prepare(`SELECT ${fields} FROM books WHERE ${field} = ?`);
                const result = stmt.get(value);
                return Promise.resolve(result ? { data: result, error: null } : { data: null, error: new Error('Not found') });
              }
            };
            return eqBuilder;
          },
          order: (orderField: string, options?: { ascending?: boolean, nullsFirst?: boolean }) => {
            const order = options?.ascending !== false ? 'ASC' : 'DESC';
            const stmt = db.prepare(`SELECT ${fields} FROM books ORDER BY ${orderField} ${order}`);
            const results = stmt.all();
            return Promise.resolve({ data: results, error: null });
          }
        };
        return queryBuilder;
      },
      async insert(data: any) {
        try {
          const id = this.generateId();
          const fields = Object.keys(data);
          const values = Object.values(data);
          const placeholders = fields.map(() => '?').join(', ');
          
          const stmt = db.prepare(`INSERT INTO books (id, ${fields.join(', ')}) VALUES (?, ${placeholders})`);
          stmt.run(id, ...values);
          
          const result = { ...data, id };
          return { data: [result], error: null };
        } catch (error) {
          return { data: null, error: error as Error };
        }
      },
      update: (data: any) => {
        return {
          eq: (field: string, value: any) => {
            return {
              async then(resolve: any) {
                try {
                  const fields = Object.keys(data);
                  const values = Object.values(data);
                  const setClause = fields.map(f => `${f} = ?`).join(', ');
                  
                  const stmt = db.prepare(`UPDATE books SET ${setClause} WHERE ${field} = ?`);
                  stmt.run(...values, value);
                  
                  const result = { data: null, error: null };
                  if (resolve) resolve(result);
                  return result;
                } catch (error) {
                  const result = { data: null, error: error as Error };
                  if (resolve) resolve(result);
                  return result;
                }
              }
            };
          }
        };
      }
    };
  }

  private generateId(): string {
    return Math.random().toString(36).substr(2, 16);
  }
}

// Storage operations
class LocalStorage {
  async upload(path: string, file: File): Promise<DatabaseResponse<{ path: string }>> {
    try {
      const filePath = `uploads/${path}`;
      const fullPath = `public/${filePath}`;
      
      // Ensure directory exists
      const dir = fullPath.substring(0, fullPath.lastIndexOf('/'));
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Write file
      const buffer = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(fullPath, buffer);

      return { data: { path: filePath }, error: null };
    } catch (error) {
      return { data: null, error: error as Error };
    }
  }

  async download(path: string): Promise<DatabaseResponse<Blob>> {
    try {
      const fullPath = `public/uploads/${path}`;
      if (!fs.existsSync(fullPath)) {
        throw new Error('File not found');
      }
      
      const buffer = fs.readFileSync(fullPath);
      const blob = new Blob([buffer]);
      
      return { data: blob, error: null };
    } catch (error) {
      return { data: null, error: error as Error };
    }
  }

  getPublicUrl(path: string) {
    return {
      data: { publicUrl: `http://localhost:8081/uploads/${path}` }
    };
  }
}

// Main client that mimics Supabase API
class LocalSupabaseClient {
  auth = new LocalAuth();
  private database = new LocalDatabase();

  from(table: string) {
    switch (table) {
      case 'books':
        return this.database.books();
      default:
        throw new Error(`Table ${table} not implemented`);
    }
  }

  get storage() {
    return {
      from: (bucket: string) => new LocalStorage()
    };
  }
}

export const localSupabase = new LocalSupabaseClient();