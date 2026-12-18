package com.hobbyvio.hobbyviobackend.controller;

import com.hobbyvio.hobbyviobackend.entity.Hobby;
import com.hobbyvio.hobbyviobackend.repository.HobbyRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/hobbies")
@CrossOrigin(origins = "*")
public class HobbyController {

    @Autowired
    private HobbyRepository hobbyRepository;

    @GetMapping
    public List<Hobby> getAllHobbies() {
        return hobbyRepository.findAll();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Hobby> getHobbyById(@PathVariable Integer id) {
        return hobbyRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }
}