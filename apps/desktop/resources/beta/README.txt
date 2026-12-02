The Windows build places rlcenter_career.dll in this folder before electron-builder runs.
The DLL in a finished installer is the one compiled from the same commit.
Setup copies it only after Install / Repair Plugin shows the file and you approve the copy.
This folder does not modify RL Career Hub.
