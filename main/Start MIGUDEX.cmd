@echo off
setlocal
cd /d "%~dp0"
if not defined MIGUDEX_RUNTIME set "MIGUDEX_RUNTIME=%CD%"
node -e "const r=require('node:module').createRequire(require('path').join(process.env.MIGUDEX_RUNTIME,'package.json'));for(const [p,v] of Object.entries(require('./package.json').dependencies)){if(r(p+'/package.json').version!==v)process.exit(1);}require('./scripts/runtime.cjs')" >nul 2>nul
if errorlevel 1 node scripts/setup.cjs
if errorlevel 1 (pause & exit /b 1)
node scripts/launch.cjs
if errorlevel 1 pause
