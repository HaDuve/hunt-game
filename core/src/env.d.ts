// The only host global core may use: present in V8, JSC and Hermes (React Native 0.74+). No DOM lib on purpose.
declare function structuredClone<T>(value: T): T;
