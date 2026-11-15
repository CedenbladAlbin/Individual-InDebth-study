// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		interface Error {
			message: string;
			/** Shown to the user so a server log entry can be found */
			errorId?: string;
		}
		interface Locals {
			userId: string | null;
			user: { id: string; email: string; name: string } | null;
		}
		interface PageData {
			user: { id: string; email: string; name: string } | null;
		}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
