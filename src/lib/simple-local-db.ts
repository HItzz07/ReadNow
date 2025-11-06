// Simple IndexedDB + localStorage-based database that mimics Supabase API
// Uses IndexedDB for large files (EPUBs) and localStorage for metadata
interface Book {
  id: string;
  user_id: string;
  title: string;
  author?: string;
  cover_url?: string;
  file_path: string;
  progress?: number;
  current_page?: string; // CFI (Canonical Fragment Identifier) for exact reading position
  last_opened?: string;
  created_at?: string;
}

interface User {
  id: string;
  email: string;
  full_name?: string;
}

interface DatabaseResponse<T = any> {
  data: T | null;
  error: Error | null;
}

// IndexedDB setup for file storage
const DB_NAME = 'KindleCloneDB';
const DB_VERSION = 1;
const FILE_STORE = 'files';

class IndexedDBStorage {
  private dbPromise: Promise<IDBDatabase>;

  constructor() {
    this.dbPromise = this.initDB();
  }

  private initDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(FILE_STORE)) {
          db.createObjectStore(FILE_STORE);
        }
      };
    });
  }

  async setItem(key: string, value: Blob | ArrayBuffer): Promise<void> {
    const db = await this.dbPromise;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([FILE_STORE], 'readwrite');
      const store = transaction.objectStore(FILE_STORE);
      const request = store.put(value, key);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getItem(key: string): Promise<Blob | null> {
    const db = await this.dbPromise;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([FILE_STORE], 'readonly');
      const store = transaction.objectStore(FILE_STORE);
      const request = store.get(key);

      request.onsuccess = () => {
        const result = request.result;
        if (result instanceof Blob) {
          resolve(result);
        } else if (result instanceof ArrayBuffer) {
          resolve(new Blob([result]));
        } else if (result) {
          // Handle base64 strings from old implementation
          fetch(result)
            .then(res => res.blob())
            .then(blob => resolve(blob))
            .catch(() => resolve(null));
        } else {
          resolve(null);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  async removeItem(key: string): Promise<void> {
    const db = await this.dbPromise;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([FILE_STORE], 'readwrite');
      const store = transaction.objectStore(FILE_STORE);
      const request = store.delete(key);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }
}

class LocalStorageAuth {
  private currentUser: User | null = null;
  private listeners: ((user: User | null) => void)[] = [];

  constructor() {
    // Restore user from localStorage
    const savedUser = localStorage.getItem('local_auth_user');
    if (savedUser) {
      this.currentUser = JSON.parse(savedUser);
    }
  }

  getUser() {
    return this.currentUser;
  }

  async getSession(): Promise<DatabaseResponse<{ session: { user: User } | null }>> {
    return {
      data: {
        session: this.currentUser ? { user: this.currentUser } : null
      },
      error: null
    };
  }

  async signInWithPassword({ email, password }: { email: string; password: string }): Promise<DatabaseResponse<any>> {
    try {
      // Simple auth - just create/find user by email
      const userId = btoa(email).replace(/=/g, ''); // Simple ID from email
      const user: User = {
        id: userId,
        email,
        full_name: email.split('@')[0]
      };

      this.currentUser = user;
      localStorage.setItem('local_auth_user', JSON.stringify(user));
      this.notifyListeners(user);

      return { data: user, error: null };
    } catch (error) {
      return { data: null, error: error as Error };
    }
  }

  async signUp({ email, password, options }: { email: string; password: string; options?: any }): Promise<DatabaseResponse<any>> {
    return this.signInWithPassword({ email, password });
  }

  async signOut(): Promise<void> {
    this.currentUser = null;
    localStorage.removeItem('local_auth_user');
    this.notifyListeners(null);
  }

  onAuthStateChange(callback: (event: string, session: { user: User } | null) => void) {
    const listener = (user: User | null) => {
      callback(user ? 'SIGNED_IN' : 'SIGNED_OUT', user ? { user } : null);
    };
    this.listeners.push(listener);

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
}

class LocalStorageDatabase {
  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  private getBooks(): Book[] {
    const books = localStorage.getItem('local_books');
    return books ? JSON.parse(books) : [];
  }

  private saveBooks(books: Book[]): void {
    localStorage.setItem('local_books', JSON.stringify(books));
  }

  books() {
    return {
      select: (fields: string = '*') => {
        return {
          eq: (field: string, value: any) => {
            return {
              order: (orderField: string, options?: { ascending?: boolean }) => {
                const books = this.getBooks();
                const filtered = books.filter(book => book[field as keyof Book] === value);
                
                if (orderField === 'last_opened') {
                  filtered.sort((a, b) => {
                    const aDate = a.last_opened ? new Date(a.last_opened).getTime() : 0;
                    const bDate = b.last_opened ? new Date(b.last_opened).getTime() : 0;
                    return options?.ascending ? aDate - bDate : bDate - aDate;
                  });
                }
                
                return Promise.resolve({ data: filtered, error: null });
              },
              single: () => {
                const books = this.getBooks();
                const found = books.find(book => book[field as keyof Book] === value);
                return Promise.resolve({ 
                  data: found || null, 
                  error: found ? null : new Error('Not found') 
                });
              }
            };
          }
        };
      },
      insert: (data: Omit<Book, 'id'>) => {
        try {
          const books = this.getBooks();
          const newBook: Book = {
            ...data,
            id: this.generateId(),
            created_at: new Date().toISOString()
          };
          books.push(newBook);
          this.saveBooks(books);
          
          return Promise.resolve({ data: [newBook], error: null });
        } catch (error) {
          return Promise.resolve({ data: null, error: error as Error });
        }
      },
      update: (data: Partial<Book>) => {
        return {
          eq: (field: string, value: any) => {
            try {
              const books = this.getBooks();
              const index = books.findIndex(book => book[field as keyof Book] === value);
              
              if (index !== -1) {
                books[index] = { ...books[index], ...data };
                this.saveBooks(books);
              }
              
              return Promise.resolve({ data: null, error: null });
            } catch (error) {
              return Promise.resolve({ data: null, error: error as Error });
            }
          }
        };
      },
      delete: () => {
        return {
          eq: (field: string, value: any) => {
            try {
              const books = this.getBooks();
              const filtered = books.filter(book => book[field as keyof Book] !== value);
              this.saveBooks(filtered);
              return Promise.resolve({ data: null, error: null });
            } catch (error) {
              return Promise.resolve({ data: null, error: error as Error });
            }
          }
        };
      }
    };
  }
}

class LocalStorageStorage {
  private fileStorage = new IndexedDBStorage();
  
  upload(filePath: string, file: File) {
    return new Promise<DatabaseResponse<{ path: string }>>((resolve) => {
      // Store the file directly as a Blob in IndexedDB
      this.fileStorage.setItem(filePath, file)
        .then(() => {
          resolve({ data: { path: filePath }, error: null });
        })
        .catch((error) => {
          console.error('IndexedDB upload error:', error);
          resolve({ data: null, error: new Error('Storage quota exceeded or IndexedDB error. Try a smaller file.') });
        });
    });
  }

  download(filePath: string) {
    return new Promise<DatabaseResponse<Blob>>((resolve) => {
      this.fileStorage.getItem(filePath)
        .then((blob) => {
          if (!blob) {
            resolve({ data: null, error: new Error('File not found') });
            return;
          }
          resolve({ data: blob, error: null });
        })
        .catch((error) => {
          console.error('IndexedDB download error:', error);
          resolve({ data: null, error: error as Error });
        });
    });
  }

  getPublicUrl(filePath: string) {
    // Return a promise-like object that can be awaited
    return {
      data: {
        publicUrl: `indexeddb://${filePath}` // Special URL scheme for IndexedDB files
      }
    };
  }

  async getBlobUrl(filePath: string): Promise<string> {
    try {
      const blob = await this.fileStorage.getItem(filePath);
      if (!blob) return '';
      return URL.createObjectURL(blob);
    } catch (error) {
      console.error('Error creating blob URL:', error);
      return '';
    }
  }
}

class LocalSupabaseClient {
  auth = new LocalStorageAuth();
  private database = new LocalStorageDatabase();
  storage = {
    from: (bucket: string) => new LocalStorageStorage()
  };

  from(table: string) {
    switch (table) {
      case 'books':
        return this.database.books();
      default:
        throw new Error(`Table ${table} not implemented`);
    }
  }
}

export const localSupabase = new LocalSupabaseClient();