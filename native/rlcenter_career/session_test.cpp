#include "src/SessionFile.h"

#include <iostream>

int main() {
  const CareerSession session = readCareerSession();
  if (session.loaded) return 1;
  if (session.error.empty()) return 2;
  std::cout << "session file was not armed\n";
  return 0;
}
