cmake_minimum_required(VERSION 3.20)

# Refuse before project() selects a compiler. BakkesMod plugins are Windows DLLs.
if(NOT WIN32)
  message(FATAL_ERROR
    "rlcenter_career.dll is a Windows BakkesMod plugin. Configure was refused because this host is not Windows. "
    "The SDK is not vendored. On Windows, install Visual Studio 2022 with the C++ workload, clone https://github.com/bakkesmodorg/BakkesModSDK, and pass -DBAKKESMOD_SDK_DIR=<path>.")
endif()

project(rlcenter_career LANGUAGES CXX)

if(NOT BAKKESMOD_SDK_DIR)
  message(FATAL_ERROR "Set BAKKESMOD_SDK_DIR to a BakkesModSDK checkout. This repository does not include the SDK, so the DLL cannot be built here.")
endif()

add_library(rlcenter_career SHARED
  src/RLCenterCareer.cpp
  src/BridgeClient.cpp
  src/SessionFile.cpp
)
target_include_directories(rlcenter_career PRIVATE
  "${BAKKESMOD_SDK_DIR}/include"
  src
)
target_compile_features(rlcenter_career PRIVATE cxx_std_17)
target_compile_definitions(rlcenter_career PRIVATE _CRT_SECURE_NO_WARNINGS)
if(EXISTS "${BAKKESMOD_SDK_DIR}/lib/pluginsdk.lib")
  target_link_libraries(rlcenter_career PRIVATE "${BAKKESMOD_SDK_DIR}/lib/pluginsdk.lib" ws2_32)
else()
  message(FATAL_ERROR "pluginsdk.lib was not found under ${BAKKESMOD_SDK_DIR}/lib. The public SDK names that library pluginsdk.lib. The DLL was not linked.")
endif()
set_target_properties(rlcenter_career PROPERTIES OUTPUT_NAME "rlcenter_career")
