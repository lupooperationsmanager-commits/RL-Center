"""Keep one MatchManager alive for an offline session. The DLL is the score authority."""
from pathlib import Path
import sys
import tomllib

def check(path):
    config = tomllib.loads(path.read_text(encoding='utf-8'))
    cars = config['cars']
    if config['rlbot']['launcher'] not in ('Epic','Steam') or config.get('scripts'):
        raise ValueError('Unsupported launch options.')
    if len(cars) != 6 or [c['team'] for c in cars] != [0,0,0,1,1,1]:
        raise ValueError('A 3v3 plan is required.')
    for i, car in enumerate(cars):
        if car['type'] != ('Psyonix' if i else 'Human') or 'config_file' in car or 'loadout_file' in car:
            raise ValueError('Only built-in cars are allowed.')

def main():
    from rlbot.managers import MatchManager
    manager = MatchManager()
    try:
        for command in sys.stdin:
            command = command.strip()
            if command == 'quit':
                break
            if command not in ('practice','play'):
                raise ValueError('Unknown match command.')
            path = Path.cwd() / (command + '.toml')
            check(path)
            manager.start_match(path, wait_for_start=True)
            print('RLC_READY',flush=True)
    finally:
        manager.disconnect()

if __name__ == '__main__':
    main()
