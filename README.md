# ZeroH Attendance

A responsive employee attendance portal for ZeroH Pure Water Solutions, built with React, Vite and Supabase.

## Features
- Role-based Admin, Manager and Employee views
- Supabase email/password authentication
- GPS check-in and check-out (browser permission required)
- Captures timestamp, latitude, longitude and GPS accuracy at punch time
- Attendance history, date filters, working-hour calculations and CSV export
- RLS policies so employees see their own data, managers see assigned team members, and admins see company records
- Responsive mobile and desktop layout

## 1. Supabase setup
1. Create a Supabase project.
2. Open **SQL Editor** and run all of `supabase/schema.sql`.
3. Open **Project Settings > API** and copy the Project URL and anon/publishable key.
4. In Supabase **Authentication > Users**, create your first administrator account.
5. In SQL Editor, promote that user (replace the email):
   ```sql
   update public.profiles
   set role='admin', full_name='ZeroH Administrator'
   where email='admin@yourdomain.com';
   ```
6. Create Manager and Employee accounts in Authentication > Users. The database trigger creates an employee profile automatically. Set roles and team assignment:
   ```sql
   update public.profiles set role='manager', full_name='Manager Name'
   where email='manager@yourdomain.com';

   update public.profiles
   set role='employee', manager_id=(select id from public.profiles where email='manager@yourdomain.com'),
       full_name='Employee Name', employee_code='ZH001', department='Field Service'
   where email='employee@yourdomain.com';
   ```
   For multiple managers, assign each employee to the correct manager. `manager_id` controls team visibility.

## 2. Run locally
```bash
npm install
cp .env.example .env
```
Put your project values in `.env`:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
```
Then:
```bash
npm run dev
```

## 3. Deploy on Vercel
1. Upload this project to a new GitHub repository.
2. In Vercel, import the repository.
3. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Deploy. Vercel provides HTTPS, which is required for browser geolocation outside localhost.
5. In Supabase Authentication > URL Configuration, add your Vercel production URL to Site URL and Redirect URLs.

## Important security and product notes
- GPS is requested only after the employee presses Check in or Check out. There is no background or continuous location tracking.
- Geolocation requires user permission and a secure HTTPS origin (localhost is allowed for development).
- GPS accuracy varies by device and environment. The app records the browser-reported accuracy; it does not prove a person is physically present or prevent spoofed GPS.
- The browser captures GPS and timestamp, but a production payroll-grade system should move punch creation into a server-side Edge Function that validates server time, geofence, device policy and audit events.
- This starter uses Supabase Auth user creation in the dashboard. Do not expose service-role credentials in frontend code.
- Before production, configure email/password policies, MFA for admins, backups, retention, privacy notice and local employment/privacy compliance.
- Managers can view only employees whose `manager_id` points to them. Admins can read all records.
- This version exports CSV (Excel opens CSV). PDF export and employee invitation workflow can be added in a later iteration.
