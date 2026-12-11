import { Redirect } from 'expo-router';
import React from 'react';

export default function AuthIndexRedirect() {
  return <Redirect href="/(auth)/welcome" />;
}
