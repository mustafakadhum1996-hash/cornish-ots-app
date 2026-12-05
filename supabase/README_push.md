# Judge Call Push Notifications — Supabase Setup

Follow these steps in the Supabase Dashboard (no coding required):

## 1. Create the `admin_push_tokens` table
1. Open your Supabase project dashboard.
2. Go to **SQL Editor** → **New query**.
3. Copy and paste the contents of `supabase/judge_push.sql`.
4. Click **Run**.

## 2. Add Edge Function Secrets
1. Go to **Edge Functions** → **Manage Secrets** (or **Project Settings** → **Edge Functions** → **Secrets**).
2. Add these two secrets:
   - `WEBHOOK_SECRET`: any long random password you invent (save it for Step 4).
   - `FCM_SERVICE_ACCOUNT_JSON`: paste the entire contents of your Firebase service-account `.json` file.

## 3. Deploy the `judge-push` Edge Function
1. Go to **Edge Functions** → **Create a new function** (or deploy via dashboard).
2. Name it `judge-push`.
3. Paste the contents of `supabase/functions/judge-push/index.ts`.
4. **Important:** Turn **Verify JWT** **OFF** (because the database webhook calls this function with `x-webhook-secret` instead of a user JWT).
5. Deploy the function and copy its URL (e.g. `https://<project-ref>.supabase.co/functions/v1/judge-push`).

## 4. Create the Database Webhook
1. Go to **Database** → **Webhooks** → **Create a new hook**.
2. **Name**: `judge_calls_push`
3. **Table**: `judge_calls`
4. **Events**: check **Insert** only.
5. **Type**: **HTTP Request**
   - **Method**: `POST`
   - **URL**: paste the `judge-push` Edge Function URL from Step 3.
6. **HTTP Headers**: add a header:
   - **Name**: `x-webhook-secret`
   - **Value**: the exact `WEBHOOK_SECRET` you created in Step 2.
7. Click **Create webhook**.
