import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import OpenAI from 'openai';
import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

const app=express(), root=path.dirname(fileURLToPath(import.meta.url));
const dbPath=process.env.DATABASE_PATH || path.join(root,'data','zenvora.sqlite');
import { mkdirSync } from 'node:fs';
mkdirSync(path.dirname(dbPath),{recursive:true});
const db=new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL,expires_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,question TEXT NOT NULL,answer TEXT NOT NULL,created_at TEXT NOT NULL,FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS history_user_date ON history(user_id,created_at DESC);`);
const ai=process.env.OPENAI_API_KEY?new OpenAI({apiKey:process.env.OPENAI_API_KEY}):null;
app.set('trust proxy',1);
app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:'30kb'}));
app.use('/api/',rateLimit({windowMs:60_000,limit:30,standardHeaders:true,legacyHeaders:false}));
const authLimiter=rateLimit({windowMs:15*60_000,limit:8,standardHeaders:true,legacyHeaders:false,message:{error:'Too many sign-in attempts. Please wait and try again.'}});
const cookieName='zenvora_session';
const hashToken=t=>createHash('sha256').update(t).digest('hex');
function readCookie(req,name){const raw=req.headers.cookie||'';for(const part of raw.split(';')){const [k,...v]=part.trim().split('=');if(k===name)return decodeURIComponent(v.join('='));}return null;}
function currentUser(req){const token=readCookie(req,cookieName);if(!token)return null;const row=db.prepare('SELECT users.id,users.email,sessions.expires_at FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=?').get(hashToken(token));if(!row)return null;if(row.expires_at<Date.now()){db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(token));return null;}return row;}
function requireUser(req,res,next){const user=currentUser(req);if(!user)return res.status(401).json({error:'Please sign in to use your personal workspace.'});req.user=user;next();}
function setSession(res,userId){const token=randomBytes(32).toString('base64url'),expires=Date.now()+30*24*60*60*1000;db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(hashToken(token),userId,expires);res.cookie(cookieName,token,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:30*24*60*60*1000});}
function validEmail(v){return typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);}
function passwordHash(password,salt=randomBytes(16).toString('hex')){return `${salt}:${scryptSync(password,salt,64).toString('hex')}`;}
function passwordMatches(password,stored){const [salt,key]=stored.split(':');const actual=scryptSync(password,salt,64),expected=Buffer.from(key,'hex');return actual.length===expected.length&&timingSafeEqual(actual,expected);}
app.get('/api/health',(_,res)=>res.json({ok:true,aiConfigured:Boolean(ai),accountsEnabled:true}));
app.get('/api/auth/me',(req,res)=>{const u=currentUser(req);res.json({user:u?{id:u.id,email:u.email}:null});});
app.post('/api/auth/register',authLimiter,(req,res)=>{const email=String(req.body?.email||'').trim().toLowerCase(),password=req.body?.password;if(!validEmail(email))return res.status(400).json({error:'Enter a valid email address.'});if(typeof password!=='string'||password.length<10||password.length>128)return res.status(400).json({error:'Use a password between 10 and 128 characters.'});try{const info=db.prepare('INSERT INTO users(email,password_hash,created_at) VALUES(?,?,?)').run(email,passwordHash(password),new Date().toISOString());setSession(res,info.lastInsertRowid);res.status(201).json({user:{id:info.lastInsertRowid,email}});}catch(e){if(String(e.code).includes('CONSTRAINT'))return res.status(409).json({error:'An account with this email already exists. Please sign in.'});console.error(e);res.status(500).json({error:'Could not create the account. Please try again.'});}});
app.post('/api/auth/login',authLimiter,(req,res)=>{const email=String(req.body?.email||'').trim().toLowerCase(),password=req.body?.password;if(!validEmail(email)||typeof password!=='string')return res.status(400).json({error:'Enter your email and password.'});const user=db.prepare('SELECT id,email,password_hash FROM users WHERE email=?').get(email);if(!user||!passwordMatches(password,user.password_hash))return res.status(401).json({error:'Email or password is incorrect.'});setSession(res,user.id);res.json({user:{id:user.id,email:user.email}});});
app.post('/api/auth/logout',(req,res)=>{const token=readCookie(req,cookieName);if(token)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(token));res.clearCookie(cookieName,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/'});res.json({ok:true});});
app.get('/api/history',requireUser,(req,res)=>{const rows=db.prepare('SELECT id,question,answer,created_at AS createdAt FROM history WHERE user_id=? ORDER BY id DESC LIMIT 50').all(req.user.id);res.json({items:rows});});
app.delete('/api/history/:id',requireUser,(req,res)=>{const id=Number(req.params.id);if(!Number.isSafeInteger(id))return res.status(400).json({error:'Invalid history item.'});db.prepare('DELETE FROM history WHERE id=? AND user_id=?').run(id,req.user.id);res.json({ok:true});});
app.post('/api/solve',async(req,res)=>{const problem=typeof req.body?.problem==='string'?req.body.problem.trim():'';if(problem.length<8||problem.length>3000)return res.status(400).json({error:'Please enter a challenge between 8 and 3,000 characters.'});if(!ai)return res.status(503).json({error:'AI is not connected yet. Add your private API key in the hosting environment to enable live answers.'});try{const response=await ai.responses.create({model:process.env.OPENAI_MODEL||'gpt-4.1-mini',instructions:'You are ZENVORA, a careful practical problem-solving assistant. Reply in the language used by the user. Give a short title, explain the core challenge, propose a realistic strategy, list 3-5 concrete next actions, and mention relevant risks or assumptions. Use clear headings and concise bullets. Do not claim to have performed actions. For high-stakes topics, provide general information and recommend a qualified professional. Do not help with dangerous or illegal actions.',input:problem,max_output_tokens:1000});const answer=response.output_text||'No answer was returned. Please try again.';const user=currentUser(req);let saved=false;if(user){db.prepare('INSERT INTO history(user_id,question,answer,created_at) VALUES(?,?,?,?)').run(user.id,problem,answer,new Date().toISOString());saved=true;}res.json({answer,saved});}catch(err){console.error('AI request failed:',err.message);res.status(502).json({error:'ZENVORA could not complete that request. Please try again.'});}});
app.use(express.static(path.join(root,'public')));
app.get('*',(_,res)=>res.sendFile(path.join(root,'public','index.html')));
const port=process.env.PORT||3000;app.listen(port,'0.0.0.0',()=>console.log(`ZENVORA V5 running on ${port}`));
