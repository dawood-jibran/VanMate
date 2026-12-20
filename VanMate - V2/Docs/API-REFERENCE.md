# VanMate v2 — REST API Reference

Base URL: `http://localhost:3001/api`

Protected endpoints require `Authorization: Bearer <token>`.

## Authentication
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Server health check |
| `GET` | `/auth/demo-accounts` | Public | Lists seeded demo accounts |
| `POST` | `/auth/login` | Public | Authenticates role, contact, and password |
| `POST` | `/auth/register` | Public | Registers a new user account |
| `GET` | `/auth/me` | Authenticated | Returns current user session |

## State & Profiles
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/state?month=YYYY-MM` | Authenticated | Role-scoped workspace snapshot |
| `POST` | `/children` | Parent | Create a student profile |
| `DELETE` | `/children/:id` | Parent | Remove an unassigned student profile |

## Fleet, Routes & Seats
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/vans` | Owner, Admin | Register a new van and stops |
| `PUT` | `/vans/:id` | Driver, Owner | Update vehicle info, capacity, and stops |
| `PATCH` | `/vans/:id/driver` | Owner, Admin | Allocate or unassign a driver |
| `POST` | `/seats` | Parent | Request a seat on a van |
| `PATCH` | `/seats/:id` | Driver, Owner | Approve or reject a pending seat request |
| `DELETE` | `/seats/:id` | Parent, Driver, Owner | Cancel pending request or remove approved seat |

## Trips, Absences & Safety
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/absences` | Parent | Report Morning/Afternoon absence |
| `POST` | `/trips/start` | Driver | Start Morning/Afternoon trip on assigned van |
| `POST` | `/trips/:id/attendance` | Driver | Mark `Boarded`, `Not present`, or `Dropped` |
| `POST` | `/trips/:id/drop-all` | Driver | Mark all boarded students as `Dropped` |
| `POST` | `/trips/:id/advance` | Driver | Advance live route progress to next stop |
| `POST` | `/trips/:id/delay` | Driver | Broadcast delay minutes & reason to parents |
| `POST` | `/trips/:id/sos` | Driver | Trigger emergency SOS alert & incident record |
| `POST` | `/trips/:id/end` | Driver | Complete and archive active trip |

## Fees, Alerts, Reports & Analytics
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/payments` | Driver, Owner | Record fee payment and generate receipt |
| `POST` | `/payments/remind` | Driver, Owner | Send outstanding fee reminder alert |
| `POST` | `/alerts/announce` | Driver, Owner | Broadcast announcement to van/all parents |
| `PATCH` | `/alerts/:id/read` | Authenticated | Mark single alert as read |
| `POST` | `/alerts/read-all` | Authenticated | Mark all alerts as read |
| `POST` | `/reports` | Parent, Driver, Admin | Submit complaint, safety incident, or emergency |
| `PATCH` | `/reports/:id/review` | Owner, Admin | Mark report as reviewed |
| `GET` | `/analytics?from=&to=` | Owner, Admin | Financial & attendance analytics summary |
