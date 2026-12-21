import type { AuthMethod, DecodedAuthToken } from "../auth/firebaseVerifier";
import type { DatabaseClient, QueryExecutor } from "../db/pool";
import { AppError } from "../middleware/errorHandler";
import type { UserPreferencesUpdateInput } from "../schemas/common.schemas";

export interface AuthenticatedUserProfile {
  id: string;
  firebaseUid: string;
  email: string;
  displayName: string | null;
  emailVerified: boolean;
  authProvider: "local" | "firebase";
  authMethod: AuthMethod;
  preferredLanguage: "en" | "hi";
  createdAt: Date;
  lastLoginAt: Date | null;
}

export interface UserPreferencesRecord {
  preferredTheme: "light" | "dark";
  largerReadingText: boolean;
  autoPlayVoice: boolean;
  updatedAt: Date;
}

export interface UserAccountState {
  user: AuthenticatedUserProfile;
  preferences: UserPreferencesRecord;
}

interface JoinedUserRow {
  id: string;
  firebase_uid: string | null;
  email: string;
  display_name: string | null;
  email_verified: boolean;
  auth_provider: "local" | "firebase";
  auth_method: AuthMethod;
  preferred_language: "en" | "hi";
  is_active: boolean;
  created_at: Date;
  last_login_at: Date | null;
  preferred_theme: "light" | "dark" | null;
  larger_reading_text: boolean | null;
  auto_play_voice: boolean | null;
  prefs_updated_at: Date | null;
}

export interface UserRepository {
  syncFirebaseUser(token: DecodedAuthToken): Promise<UserAccountState>;
  getUserById(userId: string): Promise<UserAccountState | null>;
  updatePreferences(
    userId: string,
    input: UserPreferencesUpdateInput,
  ): Promise<UserAccountState>;
  deleteUser(userId: string, beforeCommit?: () => Promise<void>): Promise<boolean>;
}

function mapRowToAccountState(row: JoinedUserRow): UserAccountState {
  return {
    user: {
      id: row.id,
      firebaseUid: row.firebase_uid ?? "",
      email: row.email,
      displayName: row.display_name,
      emailVerified: row.email_verified,
      authProvider: row.auth_provider,
      authMethod: row.auth_method,
      preferredLanguage: row.preferred_language,
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at,
    },
    preferences: {
      preferredTheme: row.preferred_theme ?? "light",
      largerReadingText: row.larger_reading_text ?? false,
      autoPlayVoice: row.auto_play_voice ?? false,
      updatedAt: row.prefs_updated_at ?? row.created_at,
    },
  };
}

const SELECT_USER_WITH_PREFS = `
  SELECT
    u.id,
    u.firebase_uid,
    u.email,
    u.display_name,
    u.email_verified,
    u.auth_provider,
    u.auth_method,
    u.preferred_language,
    u.is_active,
    u.created_at,
    u.last_login_at,
    p.preferred_theme,
    p.larger_reading_text,
    p.auto_play_voice,
    p.updated_at AS prefs_updated_at
  FROM users u
  LEFT JOIN user_preferences p ON p.user_id = u.id
`;

export class PostgresUserRepository implements UserRepository {
  constructor(private readonly db: DatabaseClient) {}

  private async fetchById(
    executor: QueryExecutor,
    userId: string,
  ): Promise<JoinedUserRow | null> {
    const res = await executor.query<JoinedUserRow>(
      `${SELECT_USER_WITH_PREFS} WHERE u.id = $1 LIMIT 1`,
      [userId],
    );
    return res.rows[0] ?? null;
  }

  async syncFirebaseUser(token: DecodedAuthToken): Promise<UserAccountState> {
    if (!this.db.isConfigured) {
      throw new AppError(
        "Database is not configured for user persistence.",
        503,
        "DATABASE_UNAVAILABLE",
      );
    }

    return this.db.withTransaction(async (tx) => {
      // Serialize concurrent initial login/signup syncs for the same Firebase identity
      await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [token.uid]);

      const byUidRes = await tx.query<JoinedUserRow>(
        `${SELECT_USER_WITH_PREFS} WHERE u.firebase_uid = $1 LIMIT 1`,
        [token.uid],
      );
      let existing = byUidRes.rows[0] ?? null;

      if (!existing) {
        const byEmailRes = await tx.query<JoinedUserRow>(
          `${SELECT_USER_WITH_PREFS} WHERE LOWER(u.email) = LOWER($1) LIMIT 1`,
          [token.email],
        );
        const emailMatch = byEmailRes.rows[0] ?? null;

        if (emailMatch) {
          if (emailMatch.firebase_uid && emailMatch.firebase_uid !== token.uid) {
            throw new AppError(
              "Account email is associated with a different identity.",
              409,
              "AUTH_IDENTITY_CONFLICT",
            );
          }
          if (!token.emailVerified) {
            throw new AppError(
              "Please verify your email address before signing into this existing account.",
              403,
              "EMAIL_NOT_VERIFIED_FOR_LINK",
            );
          }
          existing = emailMatch;
        }
      }

      if (existing) {
        if (!existing.is_active) {
          throw new AppError("This user account has been deactivated.", 403, "ACCOUNT_INACTIVE");
        }

        await tx.query(
          `
            UPDATE users
            SET
              firebase_uid = $2,
              auth_provider = 'firebase',
              auth_method = $3,
              email = $4,
              email_verified = $5,
              display_name = COALESCE(display_name, $6),
              last_login_at = NOW(),
              updated_at = NOW()
            WHERE id = $1
          `,
          [
            existing.id,
            token.uid,
            token.authMethod,
            token.email,
            token.emailVerified,
            token.displayName,
          ],
        );

        await tx.query(
          `
            INSERT INTO user_preferences (user_id)
            VALUES ($1)
            ON CONFLICT (user_id) DO NOTHING
          `,
          [existing.id],
        );

        const refreshed = await this.fetchById(tx, existing.id);
        if (!refreshed) {
          throw new Error("Failed to load synchronized user account.");
        }
        return mapRowToAccountState(refreshed);
      }

      const inserted = await tx.query<{ id: string }>(
        `
          INSERT INTO users (
            email,
            display_name,
            auth_provider,
            firebase_uid,
            auth_method,
            email_verified,
            last_login_at
          )
          VALUES ($1, $2, 'firebase', $3, $4, $5, NOW())
          RETURNING id
        `,
        [token.email, token.displayName, token.uid, token.authMethod, token.emailVerified],
      );

      const createdId = inserted.rows[0]?.id;
      if (!createdId) {
        throw new Error("Failed to create authenticated user record.");
      }

      await tx.query(
        `
          INSERT INTO user_preferences (user_id)
          VALUES ($1)
          ON CONFLICT (user_id) DO NOTHING
        `,
        [createdId],
      );

      const created = await this.fetchById(tx, createdId);
      if (!created) {
        throw new Error("Failed to load created user record.");
      }
      return mapRowToAccountState(created);
    });
  }

  async getUserById(userId: string): Promise<UserAccountState | null> {
    const row = await this.fetchById(this.db, userId);
    if (!row || !row.is_active) {
      return null;
    }
    return mapRowToAccountState(row);
  }

  async updatePreferences(
    userId: string,
    input: UserPreferencesUpdateInput,
  ): Promise<UserAccountState> {
    return this.db.withTransaction(async (tx) => {
      const existing = await this.fetchById(tx, userId);
      if (!existing || !existing.is_active) {
        throw new AppError("User account not found.", 404, "USER_NOT_FOUND");
      }

      if (input.preferredLanguage !== undefined || input.displayName !== undefined) {
        const nextLang = input.preferredLanguage ?? existing.preferred_language;
        const nextDisplayName =
          input.displayName !== undefined ? input.displayName : existing.display_name;

        await tx.query(
          `
            UPDATE users
            SET
              preferred_language = $2,
              display_name = $3,
              updated_at = NOW()
            WHERE id = $1
          `,
          [userId, nextLang, nextDisplayName],
        );
      }

      await tx.query(
        `
          INSERT INTO user_preferences (user_id, preferred_theme, larger_reading_text, auto_play_voice)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (user_id) DO UPDATE SET
            preferred_theme = EXCLUDED.preferred_theme,
            larger_reading_text = EXCLUDED.larger_reading_text,
            auto_play_voice = EXCLUDED.auto_play_voice,
            updated_at = NOW()
        `,
        [
          userId,
          input.preferredTheme ?? existing.preferred_theme ?? "light",
          input.largerReadingText ?? existing.larger_reading_text ?? false,
          input.autoPlayVoice ?? existing.auto_play_voice ?? false,
        ],
      );

      const updated = await this.fetchById(tx, userId);
      if (!updated) {
        throw new Error("Failed to reload updated user preferences.");
      }
      return mapRowToAccountState(updated);
    });
  }

  async deleteUser(userId: string, beforeCommit?: () => Promise<void>): Promise<boolean> {
    let externalHookSucceeded = false;

    try {
      return await this.db.withTransaction(async (tx) => {
        const res = await tx.query<{ id: string }>(
          `DELETE FROM users WHERE id = $1 RETURNING id`,
          [userId],
        );
        const existed = (res.rowCount ?? 0) > 0;
        if (!existed) {
          return false;
        }
        if (beforeCommit) {
          await beforeCommit();
          externalHookSucceeded = true;
        }
        return true;
      });
    } catch (err) {
      if (externalHookSucceeded) {
        throw new AppError(
          "Authentication identity was deleted, but final database commit did not complete.",
          502,
          "PARTIAL_ACCOUNT_DELETION",
          { firebaseDeleted: true, databaseDeleted: false },
        );
      }
      throw err;
    }
  }
}
