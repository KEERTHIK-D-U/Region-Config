# RegionConfig - Centralized Delta Based Configuration System

## Project Overview

RegionConfig is a configuration management system.

It allows:
- Internal team to push config changes
- Admin to review and realease chnages
- Clients to automatically sync updates

The system support:
- Region based configs (US,EU)
- Version control
- Release Candidate workflow
- Delta updates
- Local caching using SQLite

---

## System Architecture

The system has 2 main parts:
1. Central Repo (Server)
2. Clienr Node

---

### Central Repository

Built using:
- NodeJS
- Express
- PostgreSQL

It is responsible for:
- Storing configs
- Managing versions
- Handling RC workflow
- Generating delta updates

---

## Initial System Design

![Initial Architecture](architecture-image/simple-architecture.png)

## Detailed System Design

![Detailed Architecture](architecture-image/detailed-architecture.png)

---
### Client Node

Built using:
- NodeJS
- SQLite

It is responsible for:
- Storing configs locally
- Checking server for new versions
- Applying delta updates
- Updating local version

---

## How to run the Project

### Start Server

Go to central-repo folder:
cd central-repo
node src/server.js

Server runs on: http://localhost:3000

---

### Start Client

Go to client-node folder:
cd client-node
node src/sync.js

Clinet will check for updates every 10 seconds

---

## API Endpoints

### Insert RC
POST /configs/rc

### Promote Version 
POST /configs/admin/promote

### Get Latest Version
GET /configs/latest/:region

### Get Delta
POST /configs/delta

---

## Final Result

This system ensure:
- safe config updates
- controlled relaease process
- efficient delat sync
- region isolation
- local storage on client

