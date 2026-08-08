# Frontend Dockerfile for the Chatbot Evaluation Platform.
# Leverages an Alpine-based Node.js image to build and serve the Vite React application.

# Use lightweight Node.js v20 Alpine Linux base image
FROM node:20-alpine

# Set the working directory inside the container
WORKDIR /app

# Copy package and lock files first to leverage caching of dependency layers
COPY package*.json ./

# Install npm dependencies
RUN npm install

# Copy the rest of the frontend source code and configurations
COPY . .

# Expose Vite development server port
EXPOSE 5173

# Start Vite dev server bound to interface 0.0.0.0 for external accessibility
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

